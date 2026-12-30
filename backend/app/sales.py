"""The sales page of a bakery. Every query is limited to the owner's own shop."""
from collections import defaultdict
from datetime import timedelta

from flask import Blueprint, abort, current_app, g, jsonify, request

from . import forecast
from .auth import role_required

sales = Blueprint("sales", __name__)

PERIODS = (7, 28, 91)  # whole weeks, so every period has the same number of weekends

# "Sold" means paid for. The day starts at midnight in India, not at midnight UTC.
SOLD = """
    with period as (
      select ((now() at time zone 'Asia/Kolkata')::date - %(days)s + 1) as first_day
    ), sold as (
      select o.quantity, o.total_paise, o.status, o.created_at at time zone 'Asia/Kolkata' as bought
      from orders o join listings l on l.id = o.listing_id join shops s on s.id = l.shop_id
      where s.owner_id = %(owner)s and o.status in ('paid', 'collected')
    )
"""


@sales.get("")
@role_required("owner")
def overview():
    days = request.args.get("days", 28, type=int)
    if days not in PERIODS:
        abort(400, "Choose 7, 28 or 91 days.")
    db, values = current_app.extensions["db"], {"days": days, "owner": g.user_id}

    totals = db.one(SOLD + """
        select coalesce(sum(total_paise) filter (where bought >= first_day), 0)::bigint as earned_paise,
               -- Null for a bakery that was not selling yet when the earlier period began,
               -- because comparing a full period with half of one would flatter it.
               case when (select min(bought) from sold) < first_day - %(days)s + 1
                    then coalesce(sum(total_paise) filter (where bought < first_day), 0)::bigint end as earned_before_paise,
               coalesce(sum(quantity) filter (where bought >= first_day and status = 'collected'), 0)::int as items_saved,
               count(*) filter (where bought >= first_day)::int as orders
        from period left join sold on bought >= first_day - %(days)s group by first_day""", values)

    # generate_series adds the days without sales, so a quiet day shows as zero and not as a gap.
    daily = db.all(SOLD + """
        select to_char(day, 'YYYY-MM-DD') as day, coalesce(sum(total_paise), 0)::bigint as earned_paise,
               coalesce(sum(quantity), 0)::int as items
        from period cross join generate_series(0, %(days)s - 1) as n cross join lateral (select first_day + n as day) as d
        left join sold on bought::date = day group by day order by day""", values)

    hours = db.all(SOLD + """
        select extract(hour from bought)::int as hour, count(*)::int as orders
        from sold, period where bought >= first_day group by 1 order by 1""", values)

    # Only pickups that have ended: while food is still on sale, "unsold" means nothing yet.
    items = db.all("""
        select max(l.title) as title, (array_agg(l.image_url order by l.pickup_end desc))[1] as image_url,
               sum(l.quantity_total)::int as listed, coalesce(sum(o.sold), 0)::int as sold,
               coalesce(sum(o.earned), 0)::bigint as earned_paise
        from listings l join shops s on s.id = l.shop_id
        left join lateral (
          select sum(quantity) as sold, sum(total_paise) as earned from orders
          where listing_id = l.id and status in ('paid', 'collected')) as o on true
        where s.owner_id = %(owner)s and l.pickup_end < now()
          and (l.pickup_end at time zone 'Asia/Kolkata')::date > (now() at time zone 'Asia/Kolkata')::date - %(days)s
        group by lower(trim(l.title)) order by earned_paise desc, listed desc limit 20""", values)

    return jsonify(days=days, totals=totals, daily=daily, hours=hours, items=items)


@sales.get("/forecast")
@role_required("owner")
def next_evening():
    """What will probably be left over on the bakery's next evening."""
    # Same name on the same evening is one item. Listings stopped before anyone bought are
    # usually mistakes, so they do not count.
    rows = current_app.extensions["db"].all("""
        select lower(trim(l.title)) as item, (l.pickup_start at time zone 'Asia/Kolkata')::date as day,
               sum(l.quantity_total)::int as quantity, (array_agg(l.id order by l.created_at desc))[1] as latest_id,
               max(trim(l.title)) as title, (array_agg(l.image_url order by l.created_at desc))[1] as image_url,
               (now() at time zone 'Asia/Kolkata')::date as today
        from listings l join shops s on s.id = l.shop_id
        where s.owner_id = %s and (l.is_active or l.quantity_left < l.quantity_total)
          and l.pickup_start between now() - interval '180 days' and now() + interval '1 day'
        group by 1, 2 order by 2""", [g.user_id])

    history, details = defaultdict(dict), {}
    for row in rows:
        history[row["item"]][row["day"]] = row["quantity"]
        details[row["item"]] = {name: row[name] for name in ("title", "image_url", "latest_id")}
    today = rows[0]["today"] if rows else None
    evenings = sorted({row["day"] for row in rows})
    # Once tonight's food is listed, the baker already knows. The next question is tomorrow.
    day = today + timedelta(days=1) if today in evenings else today
    result = forecast.predict(history, day) if day else None
    if result is None:
        return jsonify(ready=False, evenings_so_far=len(evenings), evenings_needed=forecast.MIN_SHOP)
    result["items"] = [{**one, **details[one["item"]]} for one in result["items"]]
    return jsonify(ready=True, day=day.isoformat(), is_today=day == today, **result)

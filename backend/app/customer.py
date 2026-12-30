"""Browsing deals (open to everyone) and ordering (customers only)."""
from uuid import UUID

import psycopg
from flask import Blueprint, abort, current_app, g, jsonify

from . import validate
from .auth import role_required

customer = Blueprint("customer", __name__)

DEAL = """
    select l.id, l.title, l.description, l.image_url, l.is_veg, l.original_price_paise,
           price_at(l.sale_price_paise, l.lowest_price_paise, l.pickup_start, l.pickup_end) as sale_price_paise,
           price_steps(l.sale_price_paise, l.lowest_price_paise, l.pickup_start, l.pickup_end) as price_steps,
           l.quantity_left, l.pickup_start, l.pickup_end, l.best_before,
           s.id as shop_id, s.name as shop_name, s.address as shop_address, s.latitude, s.longitude,
           s.kind = 'sample' as is_sample,
           r.rating, coalesce(r.rating_count, 0) as rating_count,
           (l.is_active and l.quantity_left > 0 and l.pickup_end > now()) as available
    from listings l join shops s on s.id = l.shop_id left join shop_ratings r on r.shop_id = s.id
    where s.status = 'approved' and s.kind <> 'demo'
"""

# The pickup code is the customer's proof of payment, so it stays hidden until they pay.
ORDER = """
    select o.id, o.status, o.quantity, o.unit_price_paise, o.total_paise, o.created_at, o.collected_at,
           greatest(0, ceil(extract(epoch from o.expires_at - now())))::int as seconds_left,
           case when o.status in ('paid', 'collected') then o.pickup_code end as pickup_code,
           p.status as payment_status,
           l.title, l.image_url, l.is_veg, l.pickup_start, l.pickup_end, l.best_before,
           s.id as shop_id, s.name as shop_name, s.address as shop_address, s.latitude, s.longitude,
           s.kind = 'sample' as is_sample, v.stars as my_stars, coalesce(v.tags, '{}') as my_tags
    from orders o join listings l on l.id = o.listing_id join shops s on s.id = l.shop_id
    left join payments p on p.order_id = o.id left join reviews v on v.order_id = o.id
    where o.customer_id = %s
"""

ON_SALE = " and l.is_active and l.quantity_left > 0 and l.pickup_end > now()"

TAGS = {"fresh", "good_value", "big_portion", "friendly", "easy_to_find"}

PROBLEMS = {
    "NOT_AVAILABLE": "Someone just took this, or there are fewer left than you chose.",
    "TOO_MANY_UNPAID": "You already have 2 unpaid orders. Pay for or cancel one first.",
    "INVALID_QUANTITY": "Choose a quantity from 1 to 10.",
}


def db():
    return current_app.extensions["db"]


def release_unpaid():
    """Put food from expired orders back on sale. Called before stock or orders are shown."""
    db().one("select expire_unpaid_orders()")


# ---------- Deals ----------

@customer.get("/deals")
def list_deals():
    release_unpaid()
    db().one("select refresh_samples()")
    return jsonify(db().all(
        DEAL + ON_SALE + " order by s.kind = 'sample', l.pickup_end, l.created_at limit 200"))


@customer.get("/deals/<uuid:deal_id>")
def get_deal(deal_id):
    release_unpaid()
    deal = db().one(DEAL + " and l.id = %s", [deal_id])
    if deal is None:
        abort(404, "This deal is no longer on DayEnd.")
    return jsonify(deal)


# ---------- Bakeries and favourites ----------

@customer.get("/bakeries/<uuid:shop_id>")
def get_bakery(shop_id):
    """A bakery's public page: who they are, what customers think, and what is on sale."""
    shop = db().one(
        """select s.id, s.name, s.address, s.latitude, s.longitude, s.kind = 'sample' as is_sample,
                  r.rating, coalesce(r.rating_count, 0) as rating_count
           from shops s left join shop_ratings r on r.shop_id = s.id
           where s.id = %s and s.status = 'approved' and s.kind <> 'demo'""", [shop_id])
    if shop is None:
        abort(404, "This bakery is not on DayEnd.")
    release_unpaid()
    shop["tags"] = db().all(
        """select tag, count(*)::int as count from reviews, unnest(tags) as tag
           where shop_id = %s group by tag order by count(*) desc, tag""", [shop_id])
    shop["deals"] = db().all(DEAL + ON_SALE + " and s.id = %s order by l.pickup_end, l.created_at", [shop_id])
    return jsonify(shop)


@customer.get("/favourites")
@role_required("customer")
def list_favourites():
    return jsonify(db().all(
        """select s.id, s.name from favourites f join shops s on s.id = f.shop_id
           where f.customer_id = %s and s.status = 'approved' order by s.name""", [g.user_id]))


@customer.put("/bakeries/<uuid:shop_id>/favourite")
@role_required("customer")
def set_favourite(shop_id):
    """Sending the same answer twice is safe, so a double tap cannot undo itself."""
    wanted = validate.yes_no(validate.body(), "is_favourite", "favourite")
    if not wanted:
        db().one("delete from favourites where customer_id = %s and shop_id = %s returning shop_id",
                 [g.user_id, shop_id])
    elif db().one("select id from shops where id = %s and status = 'approved' and kind <> 'demo'", [shop_id]) is None:
        abort(404, "This bakery is not on DayEnd.")
    else:
        db().one("""insert into favourites (customer_id, shop_id) values (%s, %s)
                    on conflict do nothing returning shop_id""", [g.user_id, shop_id])
    return list_favourites()


# ---------- Orders ----------

def find_order(order_id):
    order = db().one(ORDER + " and o.id = %s", [g.user_id, order_id])
    if order is None:
        abort(404, "We could not find this order.")
    return order


@customer.post("/orders")
@role_required("customer")
def reserve():
    data = validate.body()
    quantity = validate.whole_number(data, "quantity", "Quantity", 1, 10)
    try:
        listing_id = UUID(data.get("listing_id"))
    except (TypeError, ValueError, AttributeError):
        abort(400, "The request was not valid.")
    # Demo accounts must not use up a real bakery's food.
    shop = db().one(
        """select s.kind, (select is_demo from profiles where id = %s) as is_demo
           from listings l join shops s on s.id = l.shop_id where l.id = %s""",
        [g.user_id, listing_id])
    if shop and (shop["kind"] == "demo" or (shop["is_demo"] and shop["kind"] == "real")):
        abort(403, "Demo accounts can order only from sample bakeries. Sign up to order here.")
    release_unpaid()
    try:
        order = db().one("select id from reserve_listing(%s, %s, %s)", [g.user_id, listing_id, quantity])
    except psycopg.errors.RaiseException as error:
        abort(409, PROBLEMS[error.diag.message_primary])
    return jsonify(find_order(order["id"])), 201


@customer.get("/orders")
@role_required("customer")
def list_orders():
    release_unpaid()
    return jsonify(db().all(ORDER + " order by o.created_at desc limit 100", [g.user_id]))


@customer.get("/orders/<uuid:order_id>")
@role_required("customer")
def get_order(order_id):
    release_unpaid()
    return jsonify(find_order(order_id))


@customer.post("/orders/<uuid:order_id>/cancel")
@role_required("customer")
def cancel(order_id):
    find_order(order_id)  # stops with 404 if it is not theirs
    if not db().one("select cancel_order(%s, %s) as ok", [g.user_id, order_id])["ok"]:
        abort(409, "This order can no longer be cancelled.")
    return jsonify(find_order(order_id))


@customer.put("/orders/<uuid:order_id>/review")
@role_required("customer")
def review(order_id):
    """Rate an order. Only someone who bought and collected the food can do this, once per order."""
    data = validate.body()
    stars = validate.whole_number(data, "stars", "Stars", 1, 5)
    tags = data.get("tags", [])
    if not isinstance(tags, list) or not all(isinstance(tag, str) and tag in TAGS for tag in tags):
        abort(400, "Choose only from the reasons shown.")
    saved = db().one(
        """insert into reviews (order_id, customer_id, shop_id, stars, tags)
           select o.id, o.customer_id, l.shop_id, %s, %s from orders o join listings l on l.id = o.listing_id
           where o.id = %s and o.customer_id = %s and o.status = 'collected'
           on conflict (order_id) do update set stars = excluded.stars, tags = excluded.tags, updated_at = now()
           returning order_id""",
        [stars, sorted(set(tags)), order_id, g.user_id])
    if saved is None:
        find_order(order_id)  # stops with 404 if it is not theirs
        abort(409, "You can rate an order after you collect it.")
    return jsonify(find_order(order_id))


@customer.post("/orders/<uuid:order_id>/sample-pickup")
@role_required("customer")
def sample_pickup(order_id):
    """Sample bakeries have no staff, so the customer can play the baker's part."""
    done = db().one(
        """update orders o set status = 'collected', collected_at = now()
           from listings l join shops s on s.id = l.shop_id
           where o.id = %s and o.customer_id = %s and o.status = 'paid'
             and l.id = o.listing_id and s.kind = 'sample'
           returning o.id""",
        [order_id, g.user_id])
    if done is None:
        find_order(order_id)  # stops with 404 if it is not theirs
        abort(409, "Only a paid order from a sample bakery can be collected this way.")
    return jsonify(find_order(order_id))

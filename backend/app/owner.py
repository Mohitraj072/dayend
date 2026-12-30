"""Everything a bakery owner can do. Every query is limited to the owner's own shop."""
import re
from datetime import datetime, timedelta, timezone

import psycopg
from flask import Blueprint, abort, current_app, g, jsonify

from . import validate
from .auth import role_required

owner = Blueprint("owner", __name__)

SHOP_FIELDS = """id, name, address, latitude, longitude, fssai_license, status, kind,
                 (select rating from shop_ratings r where r.shop_id = shops.id) as rating,
                 coalesce((select rating_count from shop_ratings r where r.shop_id = shops.id), 0) as rating_count"""
ITEM_FIELDS = """id, title, description, image_url, is_veg, original_price_paise, sale_price_paise,
                 lowest_price_paise,
                 price_at(sale_price_paise, lowest_price_paise, pickup_start, pickup_end) as current_price_paise,
                 quantity_total, quantity_left, pickup_start, pickup_end, best_before, is_active"""


def db():
    return current_app.extensions["db"]


def my_shop():
    return db().one(f"select {SHOP_FIELDS} from shops where owner_id = %s", [g.user_id])


# ---------- The shop ----------

@owner.get("")
@role_required("owner")
def get_shop():
    shop = my_shop()
    if shop is None and db().one("select is_demo from profiles where id = %s", [g.user_id])["is_demo"]:
        db().one("select make_demo_shop(%s)", [g.user_id])
        shop = my_shop()
    return jsonify(shop)  # null until the owner sets it up


@owner.put("")
@role_required("owner")
def save_shop():
    data = validate.body()
    license_number = validate.text(data, "fssai_license", "FSSAI number", 14, 14)
    if not re.fullmatch(r"[0-9]{14}", license_number):
        abort(400, "The FSSAI number has 14 digits.")
    latitude = validate.coordinate(data, "latitude", 90)
    longitude = validate.coordinate(data, "longitude", 180)
    if (latitude is None) != (longitude is None):
        abort(400, "The shop location is not valid.")

    # Changing the name, address or licence of an approved shop needs a new check.
    shop = db().one(
        f"""
        insert into shops (owner_id, name, address, latitude, longitude, fssai_license, kind, status)
        select p.id, %s, %s, %s, %s, %s,
               case when p.is_demo then 'demo' else 'real' end,
               case when p.is_demo then 'approved' else 'pending' end
        from profiles p where p.id = %s
        on conflict (owner_id) do update set
          name = excluded.name,
          address = excluded.address,
          latitude = excluded.latitude,
          longitude = excluded.longitude,
          fssai_license = excluded.fssai_license,
          status = case
            when shops.kind = 'demo' then 'approved'
            when shops.status = 'suspended' then 'suspended'
            when shops.status = 'approved'
             and shops.name = excluded.name
             and shops.address = excluded.address
             and shops.fssai_license is not distinct from excluded.fssai_license then 'approved'
            else 'pending' end
        returning {SHOP_FIELDS}
        """,
        [
            validate.text(data, "name", "Bakery name", 2, 80),
            validate.text(data, "address", "Address", 10, 300),
            latitude,
            longitude,
            license_number,
            g.user_id,
        ],
    )
    return jsonify(shop)


# ---------- Food items ----------

def read_item():
    """Check the item form and return clean values for the database."""
    data = validate.body()
    item = {
        "title": validate.text(data, "title", "Item name", 2, 100),
        "description": validate.text(data, "description", "Description", 0, 500),
        "is_veg": validate.yes_no(data, "is_veg", "veg or non-veg"),
        "original": validate.whole_number(data, "original_price_paise", "Usual price", 100, 10_000_000),
        "sale": validate.whole_number(data, "sale_price_paise", "DayEnd price", 100, 10_000_000),
        "quantity": validate.whole_number(data, "quantity_total", "Quantity", 1, 500),
        "start": validate.moment(data, "pickup_start", "pickup start"),
        "end": validate.moment(data, "pickup_end", "pickup end"),
        "best_before": validate.moment(data, "best_before", "best before"),
        "image_url": data.get("image_url"),
        "owner": g.user_id,
    }
    now = datetime.now(timezone.utc)
    if item["sale"] >= item["original"]:
        abort(400, "The DayEnd price must be lower than the usual price.")
    if item["end"] <= item["start"]:
        abort(400, "Pickup must end after it starts.")
    if item["end"] <= now:
        abort(400, "Pickup must end in the future.")
    if item["end"] > now + timedelta(days=3):
        abort(400, "Pickup must be within the next 3 days.")
    if item["best_before"] < item["end"]:
        abort(400, "The food must be good to eat until pickup ends. Check the best before time.")

    # The price can fall by itself through the evening. Leaving this out keeps one price.
    item["lowest"] = None
    if data.get("lowest_price_paise") is not None:
        item["lowest"] = validate.whole_number(data, "lowest_price_paise", "Lowest price", 100, 10_000_000)
        if item["lowest"] >= item["sale"]:
            abort(400, "The lowest price must be lower than the DayEnd price.")
        if item["end"] - item["start"] < timedelta(hours=1):
            abort(400, "A falling price needs a pickup time of at least 1 hour.")

    # Our own drawings are used by demo bakeries. Everyone else uploads a photo.
    drawing = isinstance(item["image_url"], str) and re.fullmatch(r"/samples/[a-z-]+\.webp", item["image_url"])
    if item["image_url"] is not None and not drawing:
        folder = f"{current_app.config['SUPABASE_URL']}/storage/v1/object/public/food-photos/{g.user_id}/"
        if not (isinstance(item["image_url"], str)
                and re.fullmatch(re.escape(folder) + r"[0-9a-f-]{36}\.jpg", item["image_url"])):
            abort(400, "The photo is not valid. Upload it again.")
    return item


@owner.get("/items")
@role_required("owner")
def list_items():
    return jsonify(db().all(
        f"""select {ITEM_FIELDS} from listings
            where shop_id = (select id from shops where owner_id = %s)
            order by pickup_end desc, created_at desc limit 100""",
        [g.user_id],
    ))


def find_item(item_id):
    item = db().one(
        f"""select {ITEM_FIELDS} from listings
            where id = %s and shop_id = (select id from shops where owner_id = %s)""",
        [item_id, g.user_id],
    )
    if item is None:
        abort(404, "We could not find this item.")
    return item


@owner.get("/items/<uuid:item_id>")
@role_required("owner")
def get_item(item_id):
    return jsonify(find_item(item_id))


@owner.post("/items")
@role_required("owner")
def add_item():
    item = read_item()
    saved = db().one(
        f"""
        insert into listings (shop_id, title, description, image_url, is_veg, original_price_paise,
          sale_price_paise, lowest_price_paise, quantity_total, quantity_left,
          pickup_start, pickup_end, best_before)
        select id, %(title)s, %(description)s, %(image_url)s, %(is_veg)s, %(original)s,
          %(sale)s, %(lowest)s, %(quantity)s, %(quantity)s, %(start)s, %(end)s, %(best_before)s
        from shops where owner_id = %(owner)s and status in ('pending', 'approved')
        returning {ITEM_FIELDS}
        """,
        item,
    )
    if saved is None:
        abort(403, "Set up your bakery first, or check its approval status.")
    return jsonify(saved), 201


@owner.put("/items/<uuid:item_id>")
@role_required("owner")
def edit_item(item_id):
    # quantity_total - quantity_left is what customers already hold. The new
    # quantity cannot go below it. Once someone has ordered, what the food is
    # and when to collect it cannot change. One UPDATE checks all of this, so
    # an order arriving at the same moment cannot slip through.
    saved = db().one(
        f"""
        update listings set
          title = %(title)s, description = %(description)s, image_url = %(image_url)s,
          is_veg = %(is_veg)s, original_price_paise = %(original)s,
          sale_price_paise = %(sale)s, lowest_price_paise = %(lowest)s,
          quantity_left = %(quantity)s - (quantity_total - quantity_left),
          quantity_total = %(quantity)s,
          pickup_start = %(start)s, pickup_end = %(end)s, best_before = %(best_before)s
        where id = %(id)s
          and shop_id = (select id from shops where owner_id = %(owner)s)
          and %(quantity)s >= quantity_total - quantity_left
          and (quantity_left = quantity_total
               or (title = %(title)s and is_veg = %(is_veg)s and pickup_start = %(start)s
                   and pickup_end = %(end)s and best_before = %(best_before)s))
        returning {ITEM_FIELDS}
        """,
        {**read_item(), "id": item_id},
    )
    if saved is None:
        current = find_item(item_id)  # stops with 404 if it is not theirs
        held = current["quantity_total"] - current["quantity_left"]
        abort(409, f"Customers have already ordered {held}. You can change the price, photo and "
                   f"description, or set a quantity of {held} or more.")
    return jsonify(saved)


@owner.put("/items/<uuid:item_id>/active")
@role_required("owner")
def set_active(item_id):
    active = validate.yes_no(validate.body(), "is_active", "selling")
    saved = db().one(
        f"""update listings set is_active = %s
            where id = %s and shop_id = (select id from shops where owner_id = %s)
            returning {ITEM_FIELDS}""",
        [active, item_id, g.user_id],
    )
    if saved is None:
        abort(404, "We could not find this item.")
    return jsonify(saved)


# ---------- Orders and pickup ----------

SHOP_ORDER = """
    select o.id, o.status, o.quantity, o.total_paise, o.collected_at,
           l.title, l.is_veg, l.pickup_start, l.pickup_end,
           split_part(c.full_name, ' ', 1) as customer_name,
           case when s.kind = 'demo' and o.status = 'paid'
                then left(o.pickup_code::text, 8) end as demo_code
    from orders o join listings l on l.id = o.listing_id
    join shops s on s.id = l.shop_id join profiles c on c.id = o.customer_id
    where s.owner_id = %s
"""


@owner.get("/orders")
@role_required("owner")
def list_orders():
    """Paid orders to hand over, and the ones collected in the last day."""
    return jsonify(db().all(
        SHOP_ORDER + """ and (o.status = 'paid' or o.collected_at > now() - interval '1 day')
                         order by o.status desc, l.pickup_end, o.created_at limit 200""",
        [g.user_id],
    ))


@owner.post("/collect")
@role_required("owner")
def collect():
    """Hand over an order. Accepts the full code from the QR, or its first 8 characters typed in."""
    code = re.sub(r"[\s-]", "", validate.text(validate.body(), "code", "Pickup code", 8, 60)).lower()
    if not re.fullmatch(r"[0-9a-f]{8}|[0-9a-f]{32}", code):
        abort(400, "This is not a DayEnd pickup code.")
    matches = db().all(
        """select o.id, o.status, o.pickup_code from orders o
           join listings l on l.id = o.listing_id join shops s on s.id = l.shop_id
           where s.owner_id = %s and starts_with(replace(o.pickup_code::text, '-', ''), %s)
             and o.status in ('paid', 'collected')""",
        [g.user_id, code],
    )
    if not matches:
        abort(404, "No paid order at your bakery has this code.")
    if len(matches) > 1:
        abort(409, "Two orders share this short code. Scan the QR code instead.")
    if matches[0]["status"] == "collected":
        abort(409, "This order was already collected.")
    try:
        db().one("select id from collect_order(%s, %s)", [g.user_id, matches[0]["pickup_code"]])
    except psycopg.errors.RaiseException:  # another device scanned it a moment ago
        abort(409, "This order was already collected.")
    return jsonify(db().one(SHOP_ORDER + " and o.id = %s", [g.user_id, matches[0]["id"]]))

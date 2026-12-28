"""Everything a bakery owner can do. Every query is limited to the owner's own shop."""
import re
from datetime import datetime, timedelta, timezone

from flask import Blueprint, abort, current_app, g, jsonify

from . import validate
from .auth import role_required

owner = Blueprint("owner", __name__)

SHOP_FIELDS = "id, name, address, latitude, longitude, fssai_license, status"
ITEM_FIELDS = """id, title, description, image_url, is_veg, original_price_paise, sale_price_paise,
                 quantity_total, quantity_left, pickup_start, pickup_end, best_before, is_active"""


def db():
    return current_app.extensions["db"]


def my_shop():
    return db().one(f"select {SHOP_FIELDS} from shops where owner_id = %s", [g.user_id])


# ---------- The shop ----------

@owner.get("")
@role_required("owner")
def get_shop():
    return jsonify(my_shop())  # null until the owner sets it up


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
        insert into shops (owner_id, name, address, latitude, longitude, fssai_license)
        values (%s, %s, %s, %s, %s, %s)
        on conflict (owner_id) do update set
          name = excluded.name,
          address = excluded.address,
          latitude = excluded.latitude,
          longitude = excluded.longitude,
          fssai_license = excluded.fssai_license,
          status = case
            when shops.status = 'suspended' then 'suspended'
            when shops.status = 'approved'
             and shops.name = excluded.name
             and shops.address = excluded.address
             and shops.fssai_license is not distinct from excluded.fssai_license then 'approved'
            else 'pending' end
        returning {SHOP_FIELDS}
        """,
        [
            g.user_id,
            validate.text(data, "name", "Bakery name", 2, 80),
            validate.text(data, "address", "Address", 10, 300),
            latitude,
            longitude,
            license_number,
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

    if item["image_url"] is not None:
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
          sale_price_paise, quantity_total, quantity_left, pickup_start, pickup_end, best_before)
        select id, %(title)s, %(description)s, %(image_url)s, %(is_veg)s, %(original)s,
          %(sale)s, %(quantity)s, %(quantity)s, %(start)s, %(end)s, %(best_before)s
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
          is_veg = %(is_veg)s, original_price_paise = %(original)s, sale_price_paise = %(sale)s,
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

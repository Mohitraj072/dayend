"""Approving bakeries, refunds and totals. Admins only."""
from flask import Blueprint, abort, current_app, g, jsonify

from . import validate
from .auth import role_required
from .gateway import GatewayError

admin = Blueprint("admin", __name__)

# What an admin may do next, for each status a bakery can have.
NEXT = {
    "pending": ("approved", "rejected"),
    "approved": ("suspended",),
    "rejected": ("approved",),
    "suspended": ("approved",),
}


def db():
    return current_app.extensions["db"]


def everything():
    """All that the admin page shows."""
    return jsonify(
        totals=db().one(
            """select
                 coalesce(sum(o.quantity) filter (where o.status = 'collected'), 0)::int as items_saved,
                 count(*) filter (where o.status in ('paid', 'collected'))::int as orders,
                 coalesce(sum(o.total_paise) filter (where o.status in ('paid', 'collected')), 0)::bigint
                   as sales_paise,
                 (select count(*) from shops where status = 'approved' and kind = 'real')::int as bakeries
               from orders o join listings l on l.id = o.listing_id
               join shops s on s.id = l.shop_id where s.kind = 'real'"""),
        shops=db().all(
            """select s.id, s.name, s.address, s.latitude, s.longitude, s.fssai_license, s.status,
                      s.created_at, p.full_name as owner_name
               from shops s join profiles p on p.id = s.owner_id
               where s.kind = 'real' order by s.status = 'pending' desc, s.created_at limit 500"""),
        refunds=db().all(
            """select o.id as order_id, o.total_paise, o.created_at, p.full_name as customer_name, l.title
               from payments pay join orders o on o.id = pay.order_id
               join profiles p on p.id = o.customer_id join listings l on l.id = o.listing_id
               join shops s on s.id = l.shop_id
               where pay.status = 'refund_due' and s.kind = 'real' order by o.created_at limit 200"""),
        log=db().all(
            """select a.id, a.action, a.created_at, coalesce(s.name, l.title) as subject, p.full_name as admin_name
               from admin_log a join profiles p on p.id = a.admin_id
               left join shops s on s.id = a.shop_id
               left join orders o on o.id = a.order_id left join listings l on l.id = o.listing_id
               order by a.id desc limit 10"""),
    )


@admin.get("")
@role_required("admin")
def overview():
    return everything()


@admin.put("/shops/<uuid:shop_id>/status")
@role_required("admin")
def decide(shop_id):
    data = validate.body()
    status = data.get("status")
    allowed_from = [current for current, following in NEXT.items() if status in following]
    if not allowed_from:
        abort(400, "The request was not valid.")

    # The admin sends back the details they checked. If the owner changed them
    # meanwhile, nothing is approved and the admin has to look again.
    with db().transaction() as conn:
        shop = conn.execute(
            """update shops set status = %s
               where id = %s and status = any(%s) and name = %s and address = %s and fssai_license = %s
               returning id""",
            [status, shop_id, allowed_from,
             validate.text(data, "name", "Bakery name", 2, 80),
             validate.text(data, "address", "Address", 10, 300),
             validate.text(data, "fssai_license", "FSSAI number", 14, 14)],
        ).fetchone()
        if shop is None:
            abort(409, "This bakery changed while you were looking. Check its details again.")
        conn.execute("insert into admin_log (admin_id, action, shop_id) values (%s, %s, %s)",
                     [g.user_id, status, shop_id])
    return everything()


@admin.post("/orders/<uuid:order_id>/refund")
@role_required("admin")
def refund(order_id):
    # One transaction: if the provider refuses, the payment stays "refund due".
    # The row lock makes a second click wait, and then it finds nothing to refund.
    try:
        with db().transaction() as conn:
            payment = conn.execute(
                """update payments set status = 'refunded'
                   where order_id = %s and status = 'refund_due'
                   returning razorpay_payment_id, amount_paise""",
                [order_id],
            ).fetchone()
            if payment is None:
                abort(409, "This order has no refund waiting.")
            conn.execute("insert into admin_log (admin_id, action, order_id) values (%s, 'refunded', %s)",
                         [g.user_id, order_id])
            current_app.extensions["gateway"].refund(payment["razorpay_payment_id"], payment["amount_paise"])
    except GatewayError as error:
        current_app.logger.error("Refund: %s", error)
        abort(502, "The payment service did not accept the refund. Try again in a minute.")
    return everything()

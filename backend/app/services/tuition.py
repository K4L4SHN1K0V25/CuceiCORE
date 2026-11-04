"""
Colegiatura: en la UdeG no hay mensualidades, sino una orden de pago por
calendario con matrícula y holograma. Los importes por defecto son el arancel
oficial 2026 de licenciatura (escolar.udg.mx/aranceles-2026).

Simulación (el proceso real es interno y aquí no se mueve dinero):
  - El administrativo define importes y fecha límite y genera las órdenes.
  - El alumno paga: la tarjeta se acredita al momento (sin capturar datos de
    tarjeta) y la transferencia o el banco quedan por conciliar.
  - El administrativo concilia o rechaza, registra pagos en ventanilla, da
    prórrogas y condona. Una orden vencida impide agendar materias.

Importe dinámico: la orden cobra la colegiatura más los trámites con costo que
el alumno pidió en el calendario (constancias, kardex, copias…). Se calculan al
leerla, así que cancelar o rechazar un trámite lo quita. Pedir uno con la orden
ya pagada la reabre solo por la diferencia, sin que eso cuente como vencida.
"""
from __future__ import annotations

from datetime import date
from decimal import Decimal

from sqlalchemy import Date, cast, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.clock import iso, local_date, now
from app.core.deps import AuthUser
from app.core.errors import ApiError
from app.models import Calendar, Request, RequestDocumentDetails, RequestType, StudentProfile, TuitionEvent, TuitionOrder, TuitionPeriod
from app.services import documents, offer, standing
from app.services.academic import ACTIVE_STATUSES
from app.services.data import Data, es_key, matches, next_folio, payment_reference

#: Importes sugeridos cuando el calendario aún no tiene colegiatura configurada.
DEFAULT_TUITION = Decimal("201")
DEFAULT_HOLOGRAM = Decimal("39")
#: Estados de una orden que todavía no se cierra.
UNPAID_ORDER_STATUSES = ("pendiente", "por-conciliar")
#: Estados de un trámite que ya no se cobra.
UNCHARGED_REQUEST_STATUSES = ("rechazada", "cancelada")
#: Nombre visible de cada forma de pago.
METHOD_LABELS = {"tarjeta": "Tarjeta (simulada)", "transferencia": "Transferencia", "banco": "Depósito en banco", "ventanilla": "Ventanilla de Control Escolar"}
#: Etiqueta visible de cada estado de la orden.
STATUS_LABELS = {"pendiente": "Por pagar", "por-conciliar": "Por conciliar", "pagada": "Pagada", "condonada": "Condonada"}
#: Mensaje al alumno por cada acción del administrativo: (movimiento, aviso).
ACTION_LABELS = {
    "confirm": ("Pago conciliado", "Tu pago de colegiatura quedó registrado."),
    "reject": ("Pago no localizado", "No se localizó tu pago de colegiatura: revisa el motivo y vuelve a pagar."),
    "extend": ("Prórroga autorizada", "Se amplió la fecha límite de tu colegiatura."),
    "waive": ("Colegiatura condonada", "Se condonó tu colegiatura de este calendario."),
}


def _base(order: TuitionOrder) -> Decimal:
    """Importe de la colegiatura, sin trámites."""
    return order.tuition_amount + order.hologram_amount


def _base_covered(order: TuitionOrder) -> bool:
    """¿Ya se pagó o condonó la colegiatura? Lo que falte son solo trámites."""
    return order.paid_amount + order.waived_amount >= _base(order)


def is_overdue(order: TuitionOrder, today: date) -> bool:
    """¿Sigue sin cubrirse la colegiatura después de la fecha límite? Deber un trámite no cuenta."""
    return order.status == "pendiente" and order.due_on < today and not _base_covered(order)


def _extras(db: Session, orders: list[TuitionOrder]) -> dict[str, list[dict]]:
    """
    Trámites con costo de cada orden, sin los rechazados ni los cancelados.
    shortcut: el costo sale del catálogo vigente (como en el comprobante del
    trámite), así que editarlo mueve el saldo; guardarlo por solicitud lo fijaría.
    shortcut: lo pedido entre dos calendarios no entra en ninguna orden; si
    importa, hay que ligar cada solicitud a su calendario.
    """
    rows = db.execute(
        select(TuitionOrder.id, Request.id, RequestType.title, RequestType.cost, RequestDocumentDetails.copies)
        .join(Calendar, Calendar.code == TuitionOrder.calendar)
        .join(Request, Request.student_code == TuitionOrder.student_code)
        .join(RequestType, RequestType.type == Request.type)
        .outerjoin(RequestDocumentDetails, RequestDocumentDetails.request_id == Request.id)
        .where(
            TuitionOrder.id.in_([o.id for o in orders]), RequestType.cost > 0,
            Request.status.not_in(UNCHARGED_REQUEST_STATUSES), cast(Request.created_at, Date) >= Calendar.starts_on,
            or_(Calendar.is_current, cast(Request.created_at, Date) <= Calendar.ends_on),
        )
        .order_by(Request.created_at, Request.id)
    ).all()
    extras: dict[str, list[dict]] = {}
    for order_id, request_id, title, cost, copies in rows:
        extras.setdefault(order_id, []).append({"requestId": request_id, "title": title, "copies": copies or 1, "amount": cost * (copies or 1)})
    return extras


def _balance(order: TuitionOrder, extras: list[dict]) -> Decimal:
    """Lo que falta por pagar; negativo si hay saldo a favor (p. ej. se rechazó un trámite ya pagado)."""
    return _base(order) + sum((e["amount"] for e in extras), Decimal(0)) - order.paid_amount - order.waived_amount


def order_json(order: TuitionOrder, today: date, extras: list[dict]) -> dict:
    """`TuitionOrder` con importes como número y su historial en orden."""
    events = sorted(order.events, key=lambda e: (e.at, e.id))
    balance = _balance(order, extras)
    return {
        "id": order.id,
        "studentCode": order.student_code,
        "calendar": order.calendar,
        "tuitionAmount": float(order.tuition_amount),
        "hologramAmount": float(order.hologram_amount),
        "extras": [{**e, "amount": float(e["amount"])} for e in extras],
        "total": float(_base(order) + sum((e["amount"] for e in extras), Decimal(0))),
        "paidAmount": float(order.paid_amount),
        "waivedAmount": float(order.waived_amount),
        "reportedAmount": float(order.reported_amount) if order.reported_amount is not None else None,
        "balance": float(max(balance, Decimal(0))),
        "credit": float(max(-balance, Decimal(0))),
        "extrasOnly": order.status == "pendiente" and _base_covered(order),
        "dueOn": order.due_on.isoformat(),
        "status": order.status,
        "overdue": is_overdue(order, today),
        "method": order.method,
        "paidAt": iso(order.paid_at),
        "paymentReference": payment_reference(order.student_code, order.id),
        "history": [{"title": e.title, "at": iso(e.at), "by": e.by_label, "note": e.note} for e in events],
    }


def _one_json(db: Session, order: TuitionOrder) -> dict:
    """`TuitionOrder` de una orden recién modificada."""
    return order_json(order, local_date(now()), _extras(db, [order]).get(order.id, []))


def _reconcile(order: TuitionOrder, extras: list[dict]) -> None:
    """Ajusta el estado al saldo: un trámite nuevo reabre la orden y, sin saldo, se vuelve a cerrar."""
    balance = _balance(order, extras)
    if order.status in ("pagada", "condonada") and balance > 0:
        order.status, order.method, order.paid_at = "pendiente", None, None
        _event(order, "Saldo por trámites nuevos", "Control Escolar", f"Por pagar: ${balance:,.2f} MXN.")
    elif order.status == "pendiente" and balance <= 0:
        order.status = "condonada" if order.waived_amount > 0 and order.paid_amount == 0 else "pagada"
        order.paid_at = now()
        _event(order, "Saldo cubierto", "Control Escolar")


def sync(db: Session, code: str) -> None:
    """Revisa las órdenes del alumno después de pedir, cancelar o resolver un trámite (con la orden bloqueada)."""
    orders = list(db.scalars(select(TuitionOrder).where(TuitionOrder.student_code == code).with_for_update().execution_options(populate_existing=True)))
    extras = _extras(db, orders) if orders else {}
    for order in orders:
        _reconcile(order, extras.get(order.id, []))
    db.flush()


def _orders(db: Session, *conditions) -> list[TuitionOrder]:
    """Órdenes con su historial."""
    return list(db.scalars(
        select(TuitionOrder).where(*conditions).options(selectinload(TuitionOrder.events))
        .order_by(TuitionOrder.calendar.desc(), TuitionOrder.id)
    ))


def _event(order: TuitionOrder, title: str, by: str, note: str | None = None) -> None:
    """Agrega un movimiento a la orden."""
    order.events.append(TuitionEvent(title=title, at=now(), by_label=by, note=note or None))


def student_view(data: Data, code: str) -> dict:
    """`TuitionView`: orden del calendario en curso y pagos anteriores."""
    today = local_date(now())
    rows = _orders(data.db, TuitionOrder.student_code == code)
    extras = _extras(data.db, rows)
    orders = [order_json(o, today, extras.get(o.id, [])) for o in rows]
    current = next((o for o in orders if o["calendar"] == data.calendar), None)
    return {"calendar": data.calendar, "current": current, "previous": [o for o in orders if o is not current]}


def _settle(db: Session, user: AuthUser, order: TuitionOrder, status: str, method: str | None) -> None:
    """
    Cierra la orden como pagada o condonada. Quien estaba de baja administrativa
    (la consecuencia de no pagar) regresa a activo.
    """
    order.status, order.paid_at = status, now()
    if method:
        order.method = method
    profile = db.get(StudentProfile, order.student_code)
    if profile is not None and profile.status == "Baja administrativa":
        standing.apply(db, order.student_code, "Activo", user, f"Se regularizó tu colegiatura ({order.id}).")


def pay(db: Session, user: AuthUser, method: str) -> dict:
    """`student.payTuition`: paga la orden del calendario en curso (bloqueada, para no cobrar dos veces)."""
    data = Data(db)
    order = db.scalar(select(TuitionOrder).where(
        TuitionOrder.student_code == user.code, TuitionOrder.calendar == data.calendar,
    ).with_for_update())
    if order is None:
        raise ApiError(404, "Control Escolar aún no emite tu orden de pago.")
    if order.status != "pendiente":
        raise ApiError(409, "Esta orden ya no está por pagar.")
    balance = _balance(order, _extras(db, [order]).get(order.id, []))
    note = f"${balance:,.2f} MXN"
    if method == "tarjeta":
        order.paid_amount += balance
        _settle(db, user, order, "pagada", "tarjeta")
        _event(order, f"Pago acreditado: {METHOD_LABELS['tarjeta']}", user.name, note)
    else:
        order.status, order.method, order.reported_amount = "por-conciliar", method, balance
        _event(order, f"Pago reportado: {METHOD_LABELS[method]}", user.name, note)
        offer.notify(db, offer._admin_codes(db), "pago", f"Pago por conciliar: {data.name(user.code)}",
                     f"Orden {order.id} por {METHOD_LABELS[method].lower()}.", "/admin/colegiaturas?estado=por-conciliar")
    db.flush()
    return _one_json(db, order)


def receipt_lines(data: Data, order: TuitionOrder) -> list[str]:
    """Orden de pago o comprobante (según su estado) para el PDF."""
    paid = order.status in ("pagada", "condonada")
    extras = _extras(data.db, [order]).get(order.id, [])
    balance = _balance(order, extras)
    profile = data.profile(order.student_code) or {}
    lines = [
        *documents.HEADER,
        "COMPROBANTE DE COLEGIATURA" if paid else "ORDEN DE PAGO DE COLEGIATURA",
        "",
        f"Folio:                {order.id}",
        f"Calendario:           {order.calendar}",
        f"Alumno:               {data.name(order.student_code).upper()}",
        f"Código:               {order.student_code}",
        f"Carrera:              {profile.get('career', '')}",
        "",
        f"Matrícula:            ${order.tuition_amount:,.2f} MXN",
        f"Holograma:            ${order.hologram_amount:,.2f} MXN",
        *(f"{e['title']} (x{e['copies']}): ${e['amount']:,.2f} MXN" for e in extras),
        f"Total:                ${_base(order) + sum((e['amount'] for e in extras), Decimal(0)):,.2f} MXN",
        *([f"Pagado:               ${order.paid_amount:,.2f} MXN"] if order.paid_amount else []),
        *([f"Condonado:            ${order.waived_amount:,.2f} MXN"] if order.waived_amount else []),
        *([f"Por pagar:            ${balance:,.2f} MXN"] if balance > 0 else []),
        f"Fecha límite:         {order.due_on:%d/%m/%Y}",
        f"Referencia de pago:   {payment_reference(order.student_code, order.id)}",
        f"Estado:               {STATUS_LABELS[order.status].upper()}",
    ]
    if order.method:
        lines.append(f"Forma de pago:        {METHOD_LABELS[order.method]}")
    if order.paid_at:
        lines.append(f"Fecha de registro:    {documents.long_date(order.paid_at)}")
    lines += ["", "", f"Sello digital: {documents.seal(order.id, order.student_code)}", documents.FOOTER]
    return lines


def own_order(data: Data, code: str, order_id: str) -> TuitionOrder:
    """Orden del alumno o 404 (no se revela si es de otra persona)."""
    found = _orders(data.db, TuitionOrder.id == order_id, TuitionOrder.student_code == code)
    if not found:
        raise ApiError(404, "La orden de pago no existe.")
    return found[0]


# ============================================================ Administrativo


def admin_view(data: Data, status: str | None, q: str | None) -> dict:
    """`AdminTuitionView`: configuración, totales del calendario y órdenes filtradas."""
    db, today = data.db, local_date(now())
    period = db.get(TuitionPeriod, data.calendar)
    orders = _orders(db, TuitionOrder.calendar == data.calendar)
    extras = _extras(db, orders)
    stats = {
        "total": len(orders),
        "paid": sum(o.status == "pagada" for o in orders),
        "pending": sum(o.status == "pendiente" for o in orders),
        "overdue": sum(is_overdue(o, today) for o in orders),
        "toReconcile": sum(o.status == "por-conciliar" for o in orders),
        "waived": sum(o.status == "condonada" for o in orders),
        "collected": float(sum((o.paid_amount for o in orders), Decimal(0))),
        # Lo que aún se puede cobrar: el saldo de todas las órdenes sin cerrar.
        "outstanding": float(sum((max(_balance(o, extras.get(o.id, [])), Decimal(0)) for o in orders if o.status in UNPAID_ORDER_STATUSES), Decimal(0))),
        # Alumnos que podrían tener orden y aún no la tienen.
        "missing": len(_without_order(data, {o.student_code for o in orders})),
    }
    rows = []
    for o in orders:
        name = data.name(o.student_code)
        filter_status = "vencida" if is_overdue(o, today) else o.status
        if (status and status != filter_status) or not matches(q, o.id, name, o.student_code):
            continue
        rows.append({**order_json(o, today, extras.get(o.id, [])), "studentName": name})
    rows.sort(key=lambda r: (r["status"] != "por-conciliar", not r["overdue"], es_key(r["studentName"])))
    return {
        "calendar": data.calendar,
        "period": {"tuitionAmount": float(period.tuition_amount), "hologramAmount": float(period.hologram_amount), "dueOn": period.due_on.isoformat()} if period else None,
        "defaults": {"tuitionAmount": float(DEFAULT_TUITION), "hologramAmount": float(DEFAULT_HOLOGRAM)},
        "stats": stats,
        "orders": rows,
    }


def _without_order(data: Data, existing: set[str]) -> list[str]:
    """Alumnos vigentes sin orden; quien no tiene expediente (compañeros del seed) cuenta como activo."""
    statuses = dict(data.db.execute(select(StudentProfile.code, StudentProfile.status)).all())
    return [s["code"] for s in data.directory if s["code"] not in existing and statuses.get(s["code"], "Activo") in ACTIVE_STATUSES]


def save_period(db: Session, user: AuthUser, body: dict) -> None:
    """
    `admin.saveTuitionPeriod`: guarda importes y fecha límite. Las órdenes sin
    ningún pago toman los importes nuevos, y la fecha nueva salvo que tengan una
    prórroga propia (su fecha ya no coincide con la del calendario). Una orden
    reabierta por un trámite conserva la colegiatura que ya cubrió.
    """
    data = Data(db)
    period = db.scalar(select(TuitionPeriod).where(TuitionPeriod.calendar == data.calendar).with_for_update())
    old_due = period.due_on if period else None
    if period is None:
        period = TuitionPeriod(calendar=data.calendar)
        db.add(period)
    period.tuition_amount, period.hologram_amount, period.due_on = body["tuitionAmount"], body["hologramAmount"], body["dueOn"]
    for order in _orders(db, TuitionOrder.calendar == data.calendar, TuitionOrder.status == "pendiente", TuitionOrder.paid_amount == 0, TuitionOrder.waived_amount == 0):
        order.tuition_amount, order.hologram_amount = body["tuitionAmount"], body["hologramAmount"]
        if order.due_on == old_due:
            order.due_on = body["dueOn"]
    db.flush()


def generate(db: Session, user: AuthUser) -> dict:
    """`admin.generateTuitionOrders`: emite la orden de cada alumno que aún no la tiene y le avisa."""
    data = Data(db)
    # Bloquea el calendario: dos generaciones simultáneas chocarían con la orden única por alumno.
    period = db.scalar(select(TuitionPeriod).where(TuitionPeriod.calendar == data.calendar).with_for_update())
    if period is None:
        raise ApiError(400, "Primero define los importes y la fecha límite.")
    existing = set(db.scalars(select(TuitionOrder.student_code).where(TuitionOrder.calendar == data.calendar)))
    pending = _without_order(data, existing)
    for code in pending:
        order = TuitionOrder(
            id=next_folio(db, "OP", int(data.calendar[:4]), 5), student_code=code, calendar=data.calendar,
            tuition_amount=period.tuition_amount, hologram_amount=period.hologram_amount, due_on=period.due_on, status="pendiente",
        )
        _event(order, "Orden emitida", user.name)
        db.add(order)
    offer.notify(db, pending, "pago", f"Tu colegiatura {data.calendar} está lista",
                 f"Paga antes del {period.due_on:%d/%m/%Y}.", "/alumno/colegiatura")
    db.flush()
    return {"created": len(pending)}


def act(db: Session, user: AuthUser, order_id: str, body: dict) -> dict:
    """
    `admin.tuitionAction`, con la orden bloqueada:
      - confirm: concilia un pago reportado o registra uno en ventanilla.
      - reject: el pago reportado no se localizó; vuelve a estar por pagar.
      - extend: mueve la fecha límite de este alumno.
      - waive: condona la orden (dictamen de la Comisión de Condonaciones).
    """
    db.execute(select(TuitionOrder.id).where(TuitionOrder.id == order_id).with_for_update())
    found = _orders(db, TuitionOrder.id == order_id)
    if not found:
        raise ApiError(404, "La orden de pago no existe.")
    order, action = found[0], body["action"]
    extras = _extras(db, [order]).get(order.id, [])
    if action == "confirm" and order.status == "pendiente":
        order.paid_amount += _balance(order, extras)
        _settle(db, user, order, "pagada", "ventanilla")
    elif action == "confirm" and order.status == "por-conciliar":
        order.paid_amount += order.reported_amount
        order.reported_amount = None
        _settle(db, user, order, "pagada", None)
    elif action == "reject" and order.status == "por-conciliar":
        order.status, order.method, order.reported_amount = "pendiente", None, None
    elif action == "extend" and order.status == "pendiente":
        if body["dueOn"] <= local_date(now()):
            raise ApiError(422, "Revisa los campos marcados.", {"dueOn": ["La prórroga debe terminar después de hoy."]})
        order.due_on = body["dueOn"]
    elif action == "waive" and order.status in UNPAID_ORDER_STATUSES:
        _waive(db, user, order, extras)
    else:
        raise ApiError(409, "Esta acción ya no aplica al estado de la orden.")
    title, message = ACTION_LABELS[action]
    _event(order, title, user.name, body["note"])
    # Lo pedido durante la conciliación no entró en el pago: queda como saldo.
    _reconcile(order, extras)
    offer.notify(db, [order.student_code], "pago", title, message, "/alumno/colegiatura")
    db.flush()
    return _one_json(db, order)


def _waive(db: Session, user: AuthUser, order: TuitionOrder, extras: list[dict]) -> None:
    """Condona todo el saldo de ese momento, trámites incluidos; un pago reportado se descarta."""
    order.waived_amount += max(_balance(order, extras), Decimal(0))
    order.reported_amount = None
    _settle(db, user, order, "condonada", None)


def waive_current(db: Session, user: AuthUser, code: str, calendar: str, note: str) -> None:
    """Efecto de aprobar una condonación: condona la orden si sigue sin pagar."""
    order = db.scalar(select(TuitionOrder).where(
        TuitionOrder.student_code == code, TuitionOrder.calendar == calendar,
    ).with_for_update())
    if order is None or order.status not in UNPAID_ORDER_STATUSES:
        raise ApiError(400, "La orden ya no tiene saldo por condonar. Rechaza la solicitud.")
    _waive(db, user, order, _extras(db, [order]).get(order.id, []))
    _event(order, "Colegiatura condonada", user.name, note)

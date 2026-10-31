"""
Oferta académica y registro (Fase 10): el administrativo crea grupos, el
profesor acepta o propone horario, el sistema da turnos (promedio y rifa),
el alumno agenda y, cerrado el registro, el profesor crea el tablón.
"""
from datetime import datetime, timedelta, timezone

from app.services.offer import rank_students
from tests.conftest import needs_db

#: Sábado 13:00, una hora sin clases en el seed para ninguno de los alumnos.
SATURDAY = [{"day": 6, "start": "13:00", "end": "14:55", "room": "Módulo X · Aula 20"}]


def _at(minutes: int) -> str:
    """Instante ISO a `minutes` minutos de ahora."""
    return (datetime.now(timezone.utc) + timedelta(minutes=minutes)).isoformat()


def _group(course: str, section: str, professor: str = "208765432", sessions=None, capacity: int = 30) -> dict:
    return {"courseKey": course, "section": section, "capacity": capacity, "professorCode": professor, "sessions": sessions or SATURDAY}


def _open_window(laura, releases: list[dict]) -> str:
    """Periodo abierto desde hace un minuto y turnos para todos ya iniciados."""
    r = laura.post("/admin/registration/windows", json={"label": "Registro de prueba", "opensAt": _at(-1), "closesAt": _at(60), "releases": releases})
    assert r.status_code == 201, r.text
    r = laura.post("/admin/registration/turns", json={"startsAt": _at(-1), "batchSize": 500, "intervalMinutes": 0})
    assert r.status_code == 200, r.text
    return r.json()["windows"][-1]["id"]


def class_with_ana(api) -> str:
    """
    Recorre el flujo mínimo y devuelve el NRC de una clase con tablón en la
    que Ana ya se unió (lo usan otras pruebas que necesitan un aula nueva).
    """
    laura, vaz, ana = api.as_("laura"), api.as_("vazquez"), api.as_("ana")
    r = laura.post("/admin/groups", json={"groups": [_group("CC700", "d09")]})
    assert r.status_code == 201, r.text
    nrc = r.json()[0]["id"]
    assert r.json()[0]["section"] == "D09" and int(nrc) >= 209001
    assert vaz.post(f"/teaching/assignments/{nrc}/accept").status_code == 204
    window = _open_window(laura, [{"groupId": nrc, "seats": 30}])
    r = ana.post("/me/registration", json={"groupIds": [nrc]})
    assert r.status_code == 200, r.text
    assert laura.post(f"/admin/registration/windows/{window}/close").status_code == 200
    r = vaz.post(f"/teaching/assignments/{nrc}/board", json={"color": "rose", "description": "Grupo de prueba.", "welcome": ""})
    assert r.status_code == 201, r.text
    assert ana.post(f"/me/invitations/{nrc}/accept").status_code == 204
    return nrc


def test_orden_por_promedio_y_rifa():
    """Con promedio: mayor promedio, luego más créditos; sin promedio: por número de rifa."""
    students = [
        {"code": "1", "average": 80.0, "credits": 10},
        {"code": "2", "average": None, "credits": 0},
        {"code": "3", "average": 95.0, "credits": 5},
        {"code": "4", "average": 80.0, "credits": 40},
        {"code": "5", "average": None, "credits": 0},
    ]
    order = [s["code"] for s in rank_students(students, {"2": 900, "5": 15})]
    assert order == ["3", "4", "1", "5", "2"]


@needs_db
def test_oferta_propuesta_registro_y_tablon(api):
    laura, vaz, navarro, ana, diego, valeria = (api.as_(w) for w in ("laura", "vazquez", "navarro", "ana", "diego", "valeria"))

    # --- El administrativo crea dos grupos de una vez; el lote es todo o nada.
    clash = laura.post("/admin/groups", json={"groups": [_group("CC700", "D09"), _group("CC701", "D09")]})
    assert clash.status_code == 400 and "El profesor ya tiene" in clash.json()["fieldErrors"]["groups.1"][0]
    assert vaz.post("/admin/groups", json={"groups": [_group("CC700", "D09")]}).status_code == 403
    monday = [{"day": 1, "start": "07:00", "end": "08:55", "room": "Módulo Z · Aula 99"}]
    r = laura.post("/admin/groups", json={"groups": [
        _group("CC700", "D09", capacity=30), _group("CC700", "D10", professor="205123456", sessions=monday),
    ]})
    assert r.status_code == 201, r.text
    saturday_nrc, monday_nrc = (g["id"] for g in r.json())
    view = next(g for g in laura.get("/admin/groups").json() if g["group"]["id"] == saturday_nrc)
    assert view["assignmentStatus"] == "pendiente" and view["capacity"] == 30 and not view["lmsOpen"]
    assert any(n["kind"] == "asignacion" for n in vaz.get("/auth/notifications").json()["items"])

    # --- Navarro propone otro horario; el administrativo lo acepta y el grupo lo toma.
    mine = navarro.get("/teaching/assignments").json()
    assert any(i["group"]["id"] == monday_nrc for i in mine["items"]) and mine["boardBlocker"]
    assert vaz.post(f"/teaching/assignments/{monday_nrc}/accept").status_code == 404  # no es suyo
    friday = [{"day": 5, "start": "17:00", "end": "18:55", "room": "Módulo Z · Aula 99"}]
    r = navarro.post(f"/teaching/assignments/{monday_nrc}/proposal", json={"sessions": friday, "note": "Los lunes temprano doy tutorías."})
    assert r.status_code == 201, r.text
    assert any(n["kind"] == "propuesta" for n in laura.get("/auth/notifications").json()["items"])
    bad = laura.post(f"/admin/groups/{monday_nrc}/proposal", json={"decision": "rechazada", "response": "No"})
    assert bad.status_code == 422
    assert laura.post(f"/admin/groups/{monday_nrc}/proposal", json={"decision": "aceptada", "response": ""}).status_code == 200
    accepted = next(g for g in laura.get("/admin/groups").json() if g["group"]["id"] == monday_nrc)
    assert accepted["assignmentStatus"] == "aceptada" and accepted["group"]["sessions"][0]["day"] == 5
    assert vaz.post(f"/teaching/assignments/{saturday_nrc}/accept").status_code == 204

    # --- Periodo: libera 1 lugar del sábado; el lote no puede pasar del cupo.
    over = laura.post("/admin/registration/windows", json={"label": "Excede", "opensAt": _at(-1), "closesAt": _at(60),
                                                           "releases": [{"groupId": saturday_nrc, "seats": 31}]})
    assert over.status_code == 400 and "lugares por liberar" in over.json()["fieldErrors"]["releases"][0]
    assert ana.get("/me/registration").json()["canRegister"] is False  # aún no hay periodo
    r = laura.post("/admin/registration/windows", json={"label": "Primer periodo", "opensAt": _at(-1), "closesAt": _at(60),
                                                        "releases": [{"groupId": saturday_nrc, "seats": 1}, {"groupId": monday_nrc, "seats": 5}]})
    assert r.status_code == 201, r.text
    window = r.json()["id"]
    assert ana.get("/me/registration").json()["reason"].startswith("Aún no tienes turno")

    # --- Turnos: lotes de 2 cada hora; Valeria (sin promedio) entra por rifa al final.
    turns = laura.post("/admin/registration/turns", json={"startsAt": _at(-1), "batchSize": 2, "intervalMinutes": 60}).json()["turns"]
    last = turns[-1]
    assert last["student"]["code"] == "226000123" and last["byRaffle"] and last["average"] is None
    assert all(t["average"] is not None for t in turns[:-1])
    me = valeria.get("/me/registration").json()
    assert me["turn"]["byRaffle"] and me["reason"] == "Tu turno todavía no empieza."
    assert any(n["kind"] == "turno" for n in valeria.get("/auth/notifications").json()["items"])

    # --- Ana agenda; Diego ya no alcanza lugar; los dos grupos de la misma materia no se pueden juntar.
    offer = ana.get("/me/registration").json()
    assert offer["canRegister"] and any(g["id"] == saturday_nrc for o in offer["offer"] for g in o["groups"])
    twice = ana.post("/me/registration", json={"groupIds": [saturday_nrc, monday_nrc]})
    assert twice.status_code == 400 and "deja solo uno" in twice.json()["detail"]
    r = ana.post("/me/registration", json={"groupIds": [saturday_nrc]})
    assert r.status_code == 200 and saturday_nrc in r.json()["registeredIds"]
    assert any(e["group"]["id"] == saturday_nrc for e in ana.get("/me/schedule").json())
    full = diego.post("/me/registration", json={"groupIds": [saturday_nrc]})
    assert full.status_code == 400 and "ya no tiene lugares" in full.json()["detail"]
    # Ana suelta el grupo y Diego lo toma.
    assert saturday_nrc not in ana.delete(f"/me/registration/{saturday_nrc}").json()["registeredIds"]
    assert diego.post("/me/registration", json={"groupIds": [saturday_nrc]}).status_code == 200

    # --- El tablón solo se crea al cerrar el registro; la clase aparece al aceptar la invitación.
    early = vaz.post(f"/teaching/assignments/{saturday_nrc}/board", json={"color": "violet", "description": "", "welcome": ""})
    assert early.status_code == 400 and "sigue abierto" in early.json()["detail"]
    assert laura.post(f"/admin/registration/windows/{window}/close").json()["status"] == "cerrado"
    assert diego.get("/me/registration").json()["reason"] == "El periodo de registro ya cerró."
    r = vaz.post(f"/teaching/assignments/{saturday_nrc}/board",
                 json={"color": "violet", "description": "Bienvenidos.", "welcome": "Bienvenidos al curso."})
    assert r.status_code == 201, r.text
    assert vaz.post(f"/teaching/assignments/{saturday_nrc}/board", json={"color": "violet", "description": ""}).status_code == 409
    assert any(c["group"]["id"] == saturday_nrc for c in vaz.get("/teaching/classes").json())
    assert not any(c["group"]["id"] == saturday_nrc for c in diego.get("/me/classes").json())
    assert diego.get(f"/me/classes/{saturday_nrc}").status_code == 404
    assert [i["group"]["id"] for i in diego.get("/me/invitations").json()] == [saturday_nrc]
    assert any(n["kind"] == "invitacion" for n in diego.get("/auth/notifications").json()["items"])
    assert diego.post(f"/me/invitations/{saturday_nrc}/accept").status_code == 204
    detail = diego.get(f"/me/classes/{saturday_nrc}").json()
    assert detail["announcements"][0]["body"] == "Bienvenidos al curso."
    assert diego.post("/auth/notifications/read").status_code == 204
    assert diego.get("/auth/notifications").json()["unread"] == 0

    # --- Un grupo con alumnos no se borra; el cupo no baja de los inscritos.
    assert laura.delete(f"/admin/groups/{saturday_nrc}").status_code == 400
    small = laura.put(f"/admin/groups/{saturday_nrc}", json=_group("CC700", "D09", capacity=0 + 1))
    assert small.status_code == 200  # 1 inscrito, cupo 1: válido

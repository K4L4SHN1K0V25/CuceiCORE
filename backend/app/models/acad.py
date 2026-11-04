"""
Modelos del esquema `acad`: carreras, plan de estudios, calendarios,
perfiles de alumno, grupos con su horario, inscripciones y kardex.

Diseño: docs/PropuestaBASEDATOS.md §3.2 y §6 (sección ACAD).
"""
from __future__ import annotations

from datetime import date, datetime, time

from sqlalchemy import (
    CHAR,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Identity,
    Index,
    Integer,
    Numeric,
    SmallInteger,
    String,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, TIME
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import SCHEMA_ACAD, Base, check_in
from app.models.core import Area, User

#: Áreas de formación de la malla (frontend: CurriculumArea).
CURRICULUM_AREAS = ("basica-comun", "basica-particular", "especializante", "optativa")
#: Situación escolar del alumno (frontend: StudentProfile.status).
STUDENT_STATUSES = (
    "Activo", "Baja temporal", "Egresado", "Artículo 33", "Artículo 34",
    "Baja artículo 33", "Baja artículo 35", "Baja administrativa",
)
#: Origen del grupo: oferta institucional o creado por el profesor (solo datos
#: anteriores a la Fase 10: hoy todos los grupos los crea el administrativo).
GROUP_ORIGINS = ("oferta", "profesor")
#: Respuesta del profesor a un grupo que le asignaron.
ASSIGNMENT_STATUSES = ("pendiente", "aceptada", "propuesta")
#: Estado de una propuesta de horario del profesor.
PROPOSAL_STATUSES = ("pendiente", "aceptada", "rechazada")
#: Colores de portada del aula virtual (frontend: ClassColor).
CLASS_COLORS = ("blue", "emerald", "violet", "amber", "rose", "cyan")
#: Estado de una inscripción.
ENROLLMENT_STATUSES = ("inscrito", "baja")
#: Cómo llegó el alumno al grupo.
ENROLLMENT_SOURCES = ("inscripcion", "profesor", "alta")
#: Tipo de evaluación del kardex (frontend: ExamType).
EXAM_TYPES = ("ordinario", "extraordinario")


class Career(Base):
    """Carrera. El piloto solo tiene INCO; la tabla permite sumar otras."""

    __tablename__ = "careers"
    __table_args__ = {"schema": SCHEMA_ACAD}

    key: Mapped[str] = mapped_column(String(10), primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    #: Créditos requeridos para egresar (INCO: 351).
    total_credits: Mapped[int] = mapped_column(SmallInteger)
    coordination_area_id: Mapped[int] = mapped_column(SmallInteger, ForeignKey("core.areas.id"))

    coordination_area: Mapped[Area] = relationship()
    curriculum: Mapped[list[CurriculumItem]] = relationship(back_populates="career")


class Course(Base):
    """Materia. Semestre y área dependen del plan, por eso están en `CurriculumItem`."""

    __tablename__ = "courses"
    __table_args__ = (
        CheckConstraint("credits BETWEEN 1 AND 30", name="credits"),
        {"schema": SCHEMA_ACAD},
    )

    key: Mapped[str] = mapped_column(String(10), primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    credits: Mapped[int] = mapped_column(SmallInteger)

    #: Materias que deben estar aprobadas antes de cursar esta.
    prerequisites: Mapped[list[Course]] = relationship(
        secondary="acad.course_prerequisites",
        primaryjoin="Course.key == CoursePrerequisite.course_key",
        secondaryjoin="Course.key == CoursePrerequisite.prerequisite_key",
        viewonly=True,
    )


class CurriculumItem(Base):
    """Materia dentro del plan de una carrera (una celda de la malla)."""

    __tablename__ = "curriculum"
    __table_args__ = (
        CheckConstraint("semester BETWEEN 1 AND 10", name="semester"),
        CheckConstraint(check_in("area", CURRICULUM_AREAS), name="area"),
        {"schema": SCHEMA_ACAD},
    )

    career_key: Mapped[str] = mapped_column(String(10), ForeignKey("acad.careers.key"), primary_key=True)
    course_key: Mapped[str] = mapped_column(String(10), ForeignKey("acad.courses.key"), primary_key=True)
    #: Semestre en el que el plan recomienda cursarla.
    semester: Mapped[int] = mapped_column(SmallInteger)
    area: Mapped[str] = mapped_column(String(20))

    career: Mapped[Career] = relationship(back_populates="curriculum")
    course: Mapped[Course] = relationship()


class CoursePrerequisite(Base):
    """Prerrequisito: `course_key` requiere tener aprobada `prerequisite_key`."""

    __tablename__ = "course_prerequisites"
    __table_args__ = (
        CheckConstraint("course_key <> prerequisite_key", name="self"),
        # Búsqueda inversa: "¿qué materias desbloquea esta?".
        Index("ix_course_prerequisites_prerequisite_key", "prerequisite_key"),
        {"schema": SCHEMA_ACAD},
    )

    course_key: Mapped[str] = mapped_column(String(10), ForeignKey("acad.courses.key"), primary_key=True)
    prerequisite_key: Mapped[str] = mapped_column(String(10), ForeignKey("acad.courses.key"), primary_key=True)


class Calendar(Base):
    """Calendario escolar UdeG: año + A (ene-jun) o B (ago-dic)."""

    __tablename__ = "calendars"
    __table_args__ = (
        CheckConstraint("code ~ '^[12][0-9]{3}[AB]$'", name="code"),
        CheckConstraint("starts_on < ends_on", name="dates"),
        # Solo un calendario en curso a la vez.
        Index("uq_calendars_current", "is_current", unique=True, postgresql_where=text("is_current")),
        {"schema": SCHEMA_ACAD},
    )

    code: Mapped[str] = mapped_column(CHAR(5), primary_key=True)
    starts_on: Mapped[date] = mapped_column(Date)
    ends_on: Mapped[date] = mapped_column(Date)
    is_current: Mapped[bool] = mapped_column(Boolean, server_default=text("false"))


class StudentProfile(Base):
    """Datos escolares de quien tiene rol alumno."""

    __tablename__ = "student_profiles"
    __table_args__ = (
        CheckConstraint("current_semester BETWEEN 1 AND 14", name="semester"),
        CheckConstraint(check_in("status", STUDENT_STATUSES), name="status"),
        Index("ix_student_profiles_tutor_code", "tutor_code"),
        {"schema": SCHEMA_ACAD},
    )

    code: Mapped[str] = mapped_column(CHAR(9), ForeignKey("core.users.code"), primary_key=True)
    career_key: Mapped[str] = mapped_column(String(10), ForeignKey("acad.careers.key"))
    admission_calendar: Mapped[str] = mapped_column(CHAR(5), ForeignKey("acad.calendars.code"))
    current_semester: Mapped[int] = mapped_column(SmallInteger)
    status: Mapped[str] = mapped_column(String(20), server_default=text("'Activo'"))
    tutor_code: Mapped[str | None] = mapped_column(CHAR(9), ForeignKey("core.users.code"))

    user: Mapped[User] = relationship(foreign_keys=[code])
    career: Mapped[Career] = relationship()
    tutor: Mapped[User | None] = relationship(foreign_keys=[tutor_code])


class ClassGroup(Base):
    """
    Grupo (sección) de una materia en un calendario. Es a la vez la oferta
    (`capacity`) y la clase del aula virtual (`lms_*`).
    """

    __tablename__ = "class_groups"
    __table_args__ = (
        # 0 es válido: un grupo de la oferta puede estar lleno desde el inicio.
        CheckConstraint("capacity BETWEEN 0 AND 200", name="capacity"),
        CheckConstraint(check_in("origin", GROUP_ORIGINS), name="origin"),
        CheckConstraint(check_in("lms_color", CLASS_COLORS), name="color"),
        CheckConstraint(check_in("assignment_status", ASSIGNMENT_STATUSES), name="assignment"),
        CheckConstraint("nrc ~ '^[0-9]{6}$'", name="nrc"),
        CheckConstraint("section ~ '^D[0-9]{2}$'", name="section"),
        # No se repite materia + sección dentro del mismo calendario.
        UniqueConstraint("course_key", "section", "calendar"),
        Index("ix_class_groups_professor_code", "professor_code", "calendar"),
        Index("ix_class_groups_calendar", "calendar", "course_key"),
        {"schema": SCHEMA_ACAD},
    )

    #: NRC: número de referencia del curso (6 dígitos).
    nrc: Mapped[str] = mapped_column(CHAR(6), primary_key=True)
    course_key: Mapped[str] = mapped_column(String(10), ForeignKey("acad.courses.key"))
    #: Sección, p. ej. 'D01'.
    section: Mapped[str] = mapped_column(String(4))
    calendar: Mapped[str] = mapped_column(CHAR(5), ForeignKey("acad.calendars.code"))
    career_key: Mapped[str] = mapped_column(String(10), ForeignKey("acad.careers.key"))
    #: None = profesor por asignar.
    professor_code: Mapped[str | None] = mapped_column(CHAR(9), ForeignKey("core.users.code"))
    capacity: Mapped[int] = mapped_column(SmallInteger)
    origin: Mapped[str] = mapped_column(String(10), server_default=text("'oferta'"))
    lms_color: Mapped[str] = mapped_column(String(10), server_default=text("'blue'"))
    lms_description: Mapped[str] = mapped_column(String(500), server_default=text("''"))
    #: Respuesta del profesor: pendiente → aceptada, o propuesta (pidió otro horario).
    assignment_status: Mapped[str] = mapped_column(String(10), server_default=text("'pendiente'"))
    #: Cuándo el profesor creó el tablón; None = el aula aún no existe.
    lms_opened_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    course: Mapped[Course] = relationship()
    professor: Mapped[User | None] = relationship()
    #: Sesiones semanales; se borran junto con el grupo.
    sessions: Mapped[list[ClassSession]] = relationship(
        back_populates="group", cascade="all, delete-orphan", passive_deletes=True
    )
    enrollments: Mapped[list[Enrollment]] = relationship(back_populates="group")


class ClassSession(Base):
    """Sesión semanal de un grupo (de 1 a 4 por grupo, entre 07:00 y 21:00)."""

    __tablename__ = "class_sessions"
    __table_args__ = (
        CheckConstraint("weekday BETWEEN 1 AND 6", name="weekday"),
        CheckConstraint(
            "start_time < end_time AND start_time >= '07:00' AND end_time <= '21:00'", name="time"
        ),
        UniqueConstraint("nrc", "weekday", "start_time"),
        {"schema": SCHEMA_ACAD},
    )

    id: Mapped[int] = mapped_column(Integer, Identity(always=False), primary_key=True)
    nrc: Mapped[str] = mapped_column(CHAR(6), ForeignKey("acad.class_groups.nrc", ondelete="CASCADE"))
    #: 1 = lunes … 6 = sábado.
    weekday: Mapped[int] = mapped_column(SmallInteger)
    #: Hora local de Guadalajara (es un horario semanal, no un instante).
    start_time: Mapped[time] = mapped_column(TIME(precision=0))
    end_time: Mapped[time] = mapped_column(TIME(precision=0))
    #: Edificio y aula, p. ej. 'Módulo X · Aula 12'.
    room: Mapped[str] = mapped_column(String(60))

    group: Mapped[ClassGroup] = relationship(back_populates="sessions")


class Enrollment(Base):
    """
    Alumno en la lista de un grupo. Una baja no borra la fila: cambia
    `status` a 'baja' para conservar el historial y las entregas.
    """

    __tablename__ = "enrollments"
    __table_args__ = (
        CheckConstraint(check_in("status", ENROLLMENT_STATUSES), name="status"),
        CheckConstraint(check_in("source", ENROLLMENT_SOURCES), name="source"),
        # La fecha de baja existe si y solo si el estado es 'baja'.
        CheckConstraint(
            "(status = 'inscrito' AND dropped_at IS NULL) OR (status = 'baja' AND dropped_at IS NOT NULL)",
            name="drop",
        ),
        # Horario y clases del alumno: busca por alumno.
        Index("ix_enrollments_student_code", "student_code", "status", postgresql_include=["nrc"]),
        {"schema": SCHEMA_ACAD},
    )

    nrc: Mapped[str] = mapped_column(CHAR(6), ForeignKey("acad.class_groups.nrc"), primary_key=True)
    student_code: Mapped[str] = mapped_column(CHAR(9), ForeignKey("core.users.code"), primary_key=True)
    status: Mapped[str] = mapped_column(String(8), server_default=text("'inscrito'"))
    source: Mapped[str] = mapped_column(String(12))
    enrolled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    dropped_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    #: Solicitud de alta o baja que produjo el último cambio.
    request_id: Mapped[str | None] = mapped_column(String(13), ForeignKey("adm.requests.id"))
    #: Cuándo aceptó la invitación al aula; None = aún no ve el grupo en sus clases.
    lms_joined_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    group: Mapped[ClassGroup] = relationship(back_populates="enrollments")
    student: Mapped[User] = relationship()


class KardexEntry(Base):
    """Calificación final de una materia cursada (historial académico)."""

    __tablename__ = "kardex_entries"
    __table_args__ = (
        CheckConstraint("grade BETWEEN 0 AND 100", name="grade"),
        CheckConstraint(check_in("exam_type", EXAM_TYPES), name="exam_type"),
        # Un solo ordinario y un solo extraordinario por materia y calendario.
        UniqueConstraint("student_code", "course_key", "calendar", "exam_type"),
        {"schema": SCHEMA_ACAD},
    )

    id: Mapped[int] = mapped_column(Integer, Identity(always=False), primary_key=True)
    student_code: Mapped[str] = mapped_column(CHAR(9), ForeignKey("core.users.code"))
    course_key: Mapped[str] = mapped_column(String(10), ForeignKey("acad.courses.key"))
    calendar: Mapped[str] = mapped_column(CHAR(5), ForeignKey("acad.calendars.code"))
    #: Escala 0-100; se aprueba con 60 o más.
    grade: Mapped[int] = mapped_column(SmallInteger)
    exam_type: Mapped[str] = mapped_column(String(15))
    #: Grupo donde se cursó; None en historial importado.
    nrc: Mapped[str | None] = mapped_column(CHAR(6), ForeignKey("acad.class_groups.nrc"))

    course: Mapped[Course] = relationship()


class GroupProposal(Base):
    """
    Horario alterno que propone el profesor para un grupo que le asignaron.
    El administrativo la acepta (se reemplazan las sesiones) o la rechaza.
    """

    __tablename__ = "group_proposals"
    __table_args__ = (
        CheckConstraint(check_in("status", PROPOSAL_STATUSES), name="status"),
        # Una sola propuesta pendiente por grupo.
        Index("uq_group_proposals_pending", "nrc", unique=True, postgresql_where=text("status = 'pendiente'")),
        {"schema": SCHEMA_ACAD},
    )

    id: Mapped[int] = mapped_column(Integer, Identity(always=False), primary_key=True)
    nrc: Mapped[str] = mapped_column(CHAR(6), ForeignKey("acad.class_groups.nrc", ondelete="CASCADE"))
    professor_code: Mapped[str] = mapped_column(CHAR(9), ForeignKey("core.users.code"))
    #: Sesiones propuestas con la forma de `ClassSession` del frontend: [{day, start, end, room}].
    sessions: Mapped[list[dict]] = mapped_column(JSONB)
    note: Mapped[str] = mapped_column(String(500), server_default=text("''"))
    status: Mapped[str] = mapped_column(String(10), server_default=text("'pendiente'"))
    #: Comentario del administrativo al resolverla.
    response: Mapped[str] = mapped_column(String(500), server_default=text("''"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    resolved_by: Mapped[str | None] = mapped_column(CHAR(9), ForeignKey("core.users.code"))


class RegistrationWindow(Base):
    """Periodo de registro: entre `opens_at` y `closes_at` los alumnos agendan, cada uno desde su turno."""

    __tablename__ = "registration_windows"
    __table_args__ = (
        CheckConstraint("opens_at < closes_at", name="dates"),
        Index("ix_registration_windows_calendar", "calendar", "opens_at"),
        {"schema": SCHEMA_ACAD},
    )

    id: Mapped[int] = mapped_column(Integer, Identity(always=False), primary_key=True)
    calendar: Mapped[str] = mapped_column(CHAR(5), ForeignKey("acad.calendars.code"))
    label: Mapped[str] = mapped_column(String(80))
    opens_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    closes_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_by: Mapped[str] = mapped_column(CHAR(9), ForeignKey("core.users.code"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    #: Lugares que libera; se borran junto con el periodo.
    releases: Mapped[list[WindowRelease]] = relationship(cascade="all, delete-orphan", passive_deletes=True)


class WindowRelease(Base):
    """
    Lugares de un grupo que libera un periodo. Los lugares de un grupo en un
    momento dado son la suma de los periodos ya abiertos (con tope en el cupo).
    """

    __tablename__ = "window_releases"
    __table_args__ = (
        CheckConstraint("seats BETWEEN 1 AND 200", name="seats"),
        {"schema": SCHEMA_ACAD},
    )

    window_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("acad.registration_windows.id", ondelete="CASCADE"), primary_key=True
    )
    nrc: Mapped[str] = mapped_column(CHAR(6), ForeignKey("acad.class_groups.nrc", ondelete="CASCADE"), primary_key=True)
    seats: Mapped[int] = mapped_column(SmallInteger)


class RegistrationTurn(Base):
    """
    Turno de registro de un alumno en un calendario. Lo genera el sistema:
    primero por promedio general (de mayor a menor) y después, por rifa,
    quienes aún no tienen promedio (primer semestre).
    """

    __tablename__ = "registration_turns"
    __table_args__ = (
        Index("ix_registration_turns_position", "calendar", "position"),
        {"schema": SCHEMA_ACAD},
    )

    calendar: Mapped[str] = mapped_column(CHAR(5), ForeignKey("acad.calendars.code"), primary_key=True)
    student_code: Mapped[str] = mapped_column(CHAR(9), ForeignKey("core.users.code"), primary_key=True)
    #: Lugar en el orden (1 = primero).
    position: Mapped[int] = mapped_column(Integer)
    #: Promedio general al generar el turno; None = sin promedio (entra por rifa).
    average: Mapped[float | None] = mapped_column(Numeric(5, 2, asdecimal=False))
    #: Número que sacó en la rifa (solo sin promedio); se conserva al regenerar los turnos.
    raffle: Mapped[int | None] = mapped_column(Integer)
    opens_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))

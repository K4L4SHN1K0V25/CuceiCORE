"""Esquema inicial de CuceiCORE.

Crea los 4 esquemas (core, acad, lms, adm), las 31 tablas de los modelos y,
escritos a mano porque `alembic revision --autogenerate` no los detecta:
  - funciones core.set_updated_at, core.next_folio y core.audit_grade;
  - triggers de updated_at y de auditoría de calificaciones;
  - la secuencia acad.nrc_seq para los NRC nuevos (desde 209001);
  - las vistas de cálculo de docs/PropuestaBASEDATOS.md §7.

Revision ID: 95c44a1ed0f9
Revises:
Create Date: 2026-10-21 21:11:35.923449
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# Identificadores de la revisión (los usa Alembic para ordenar migraciones).
revision: str = "95c44a1ed0f9"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

#: Esquemas de la aplicación, en orden de creación.
SCHEMAS = ("core", "acad", "lms", "adm")

# -----------------------------------------------------------------------------
# Funciones
# -----------------------------------------------------------------------------

#: Trigger: pone updated_at = now() en cada UPDATE de la fila.
SET_UPDATED_AT = """
CREATE FUNCTION core.set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
"""

#: Reserva el siguiente número de folio de forma atómica (§6.1 del diseño).
#: El UPDATE de ON CONFLICT bloquea la fila del contador, así que dos
#: transacciones simultáneas nunca reciben el mismo número.
NEXT_FOLIO = """
CREATE FUNCTION core.next_folio(p_prefix VARCHAR, p_year SMALLINT) RETURNS INTEGER
LANGUAGE sql AS $$
  INSERT INTO core.folio_counters AS f (prefix, year, next_value)
  VALUES (p_prefix, p_year, 2)
  ON CONFLICT (prefix, year) DO UPDATE SET next_value = f.next_value + 1
  RETURNING next_value - 1;
$$;
"""

#: Trigger de auditoría de calificaciones (decisión #4). Registra en
#: core.grade_audit cada alta, cambio o retiro de una calificación de
#: lms.submissions o acad.kardex_entries.
#:   - Quién: `SET LOCAL app.user_code = '<código>'` en la transacción; si no
#:     está definido, en entregas se usa graded_by.
#:   - El seed lo desactiva con `SET LOCAL app.skip_grade_audit = 'on'` para no
#:     llenar la bitácora con los datos de prueba.
AUDIT_GRADE = """
CREATE FUNCTION core.audit_grade() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_old   SMALLINT;
  v_new   SMALLINT;
  v_actor CHAR(9);
BEGIN
  IF coalesce(current_setting('app.skip_grade_audit', true), '') = 'on' THEN
    RETURN NULL;
  END IF;

  -- Calificación anterior y nueva según la operación.
  IF TG_OP = 'INSERT' THEN
    v_old := NULL;      v_new := NEW.grade;
  ELSIF TG_OP = 'UPDATE' THEN
    v_old := OLD.grade; v_new := NEW.grade;
  ELSE
    v_old := OLD.grade; v_new := NULL;
  END IF;

  -- Solo interesa si la calificación realmente cambió.
  IF v_old IS NOT DISTINCT FROM v_new THEN
    RETURN NULL;
  END IF;

  v_actor := nullif(current_setting('app.user_code', true), '');

  IF TG_TABLE_NAME = 'submissions' THEN
    IF TG_OP = 'DELETE' THEN
      INSERT INTO core.grade_audit (source, task_id, student_code, old_grade, new_grade, changed_by)
      VALUES ('entrega', OLD.task_id, OLD.student_code, v_old, v_new, v_actor);
    ELSE
      -- Al retirar una calificación graded_by queda NULL; se conserva el anterior.
      INSERT INTO core.grade_audit (source, task_id, student_code, old_grade, new_grade, changed_by)
      VALUES ('entrega', NEW.task_id, NEW.student_code, v_old, v_new,
              coalesce(v_actor, NEW.graded_by, CASE WHEN TG_OP = 'UPDATE' THEN OLD.graded_by END));
    END IF;
  ELSE
    IF TG_OP = 'DELETE' THEN
      INSERT INTO core.grade_audit (source, kardex_id, student_code, old_grade, new_grade, changed_by)
      VALUES ('kardex', OLD.id, OLD.student_code, v_old, v_new, v_actor);
    ELSE
      INSERT INTO core.grade_audit (source, kardex_id, student_code, old_grade, new_grade, changed_by)
      VALUES ('kardex', NEW.id, NEW.student_code, v_old, v_new, v_actor);
    END IF;
  END IF;
  RETURN NULL;  -- trigger AFTER: el valor de retorno se ignora
END;
$$;
"""

#: Tablas con columna updated_at mantenida por trigger.
UPDATED_AT_TABLES = ("core.users", "lms.tasks", "adm.requests", "adm.cases")

#: Tablas cuyas calificaciones se auditan.
AUDITED_TABLES = ("lms.submissions", "acad.kardex_entries")

#: Secuencia de NRC para los grupos que crean los profesores (el mock empieza en 209001).
NRC_SEQUENCE = "CREATE SEQUENCE acad.nrc_seq START WITH 209001;"

# -----------------------------------------------------------------------------
# Vistas de cálculo (PropuestaBASEDATOS.md §7)
# -----------------------------------------------------------------------------

#: Cupo de cada grupo: lugares restantes = capacidad − inscritos activos.
VW_GROUP_SEATS = """
CREATE VIEW acad.vw_group_seats AS
SELECT g.nrc,
       g.capacity,
       count(e.student_code)::int              AS enrolled,
       g.capacity - count(e.student_code)::int AS seats_left
  FROM acad.class_groups g
  LEFT JOIN acad.enrollments e ON e.nrc = g.nrc AND e.status = 'inscrito'
 GROUP BY g.nrc, g.capacity;
"""

#: Calificación actual de cada alumno inscrito en cada grupo:
#: puntos / ponderación evaluada × 100 (NULL sin calificaciones).
VW_CLASS_GRADES = """
CREATE VIEW lms.vw_class_grades AS
SELECT e.nrc,
       e.student_code,
       round(sum(s.grade * t.weight / 100.0), 2)                      AS points,
       coalesce(sum(t.weight) FILTER (WHERE s.grade IS NOT NULL), 0)  AS evaluated_weight,
       round(sum(s.grade * t.weight / 100.0) * 100.0
             / nullif(sum(t.weight) FILTER (WHERE s.grade IS NOT NULL), 0), 2) AS current_average
  FROM acad.enrollments e
  LEFT JOIN lms.tasks t       ON t.nrc = e.nrc
  LEFT JOIN lms.submissions s ON s.task_id = t.id AND s.student_code = e.student_code
 WHERE e.status = 'inscrito'
 GROUP BY e.nrc, e.student_code;
"""

#: Avance del alumno: promedio general (todas las calificaciones del kardex)
#: y créditos aprobados (cada materia aprobada una sola vez).
VW_STUDENT_PROGRESS = """
CREATE VIEW acad.vw_student_progress AS
SELECT p.code AS student_code,
       p.career_key,
       c.total_credits,
       (SELECT round(avg(k.grade), 2)
          FROM acad.kardex_entries k WHERE k.student_code = p.code)            AS general_average,
       (SELECT coalesce(sum(co.credits), 0)
          FROM acad.courses co
         WHERE co.key IN (SELECT k.course_key FROM acad.kardex_entries k
                           WHERE k.student_code = p.code AND k.grade >= 60))  AS approved_credits
  FROM acad.student_profiles p
  JOIN acad.careers c ON c.key = p.career_key;
"""

#: Estado de cada materia de la malla por alumno:
#: aprobada → cursando → reprobada → disponible → bloqueada.
VW_CURRICULUM_STATUS = """
CREATE VIEW acad.vw_curriculum_status AS
SELECT p.code AS student_code,
       cu.course_key,
       cu.semester,
       cu.area,
       CASE
         WHEN EXISTS (SELECT 1 FROM acad.kardex_entries k
                       WHERE k.student_code = p.code AND k.course_key = cu.course_key AND k.grade >= 60)
           THEN 'aprobada'
         WHEN EXISTS (SELECT 1 FROM acad.enrollments e
                        JOIN acad.class_groups g ON g.nrc = e.nrc
                        JOIN acad.calendars ca   ON ca.code = g.calendar AND ca.is_current
                       WHERE e.student_code = p.code AND e.status = 'inscrito' AND g.course_key = cu.course_key)
           THEN 'cursando'
         WHEN EXISTS (SELECT 1 FROM acad.kardex_entries k
                       WHERE k.student_code = p.code AND k.course_key = cu.course_key)
           THEN 'reprobada'
         WHEN NOT EXISTS (SELECT 1 FROM acad.course_prerequisites pr
                           WHERE pr.course_key = cu.course_key
                             AND NOT EXISTS (SELECT 1 FROM acad.kardex_entries k
                                              WHERE k.student_code = p.code
                                                AND k.course_key = pr.prerequisite_key
                                                AND k.grade >= 60))
           THEN 'disponible'
         ELSE 'bloqueada'
       END AS status
  FROM acad.student_profiles p
  JOIN acad.curriculum cu ON cu.career_key = p.career_key;
"""

#: Vistas en orden de creación (se borran en orden inverso).
VIEWS = (
    ("acad.vw_group_seats", VW_GROUP_SEATS),
    ("lms.vw_class_grades", VW_CLASS_GRADES),
    ("acad.vw_student_progress", VW_STUDENT_PROGRESS),
    ("acad.vw_curriculum_status", VW_CURRICULUM_STATUS),
)


def upgrade() -> None:
    """Crea esquemas, tablas, funciones, triggers, secuencia y vistas."""
    # 1. Esquemas (autogenerate no los crea).
    for schema in SCHEMAS:
        op.execute(f"CREATE SCHEMA IF NOT EXISTS {schema}")

    # 2. Tablas e índices (generado por autogenerate a partir de app/models).
    op.create_table('calendars',
    sa.Column('code', sa.CHAR(length=5), nullable=False),
    sa.Column('starts_on', sa.Date(), nullable=False),
    sa.Column('ends_on', sa.Date(), nullable=False),
    sa.Column('is_current', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.CheckConstraint("code ~ '^[12][0-9]{3}[AB]$'", name=op.f('ck_calendars_code')),
    sa.CheckConstraint('starts_on < ends_on', name=op.f('ck_calendars_dates')),
    sa.PrimaryKeyConstraint('code', name=op.f('pk_calendars')),
    schema='acad'
    )
    op.create_index('uq_calendars_current', 'calendars', ['is_current'], unique=True, schema='acad', postgresql_where=sa.text('is_current'))
    op.create_table('courses',
    sa.Column('key', sa.String(length=10), nullable=False),
    sa.Column('name', sa.String(length=120), nullable=False),
    sa.Column('credits', sa.SmallInteger(), nullable=False),
    sa.CheckConstraint('credits BETWEEN 1 AND 30', name=op.f('ck_courses_credits')),
    sa.PrimaryKeyConstraint('key', name=op.f('pk_courses')),
    schema='acad'
    )
    op.create_table('case_topics',
    sa.Column('id', sa.SmallInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('category', sa.String(length=20), nullable=False),
    sa.Column('name', sa.String(length=80), nullable=False),
    sa.Column('is_enabled', sa.Boolean(), server_default=sa.text('true'), nullable=False),
    sa.CheckConstraint("category IN ('control-escolar', 'coordinacion', 'tutorias')", name=op.f('ck_case_topics_category')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_case_topics')),
    sa.UniqueConstraint('category', 'name', name=op.f('uq_case_topics_category')),
    schema='adm'
    )
    op.create_table('areas',
    sa.Column('id', sa.SmallInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('code', sa.String(length=30), nullable=False),
    sa.Column('name', sa.String(length=120), nullable=False),
    sa.Column('kind', sa.String(length=15), nullable=False),
    sa.CheckConstraint("kind IN ('departamento', 'coordinacion', 'servicio')", name=op.f('ck_areas_kind')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_areas')),
    sa.UniqueConstraint('code', name=op.f('uq_areas_code')),
    schema='core'
    )
    op.create_table('folio_counters',
    sa.Column('prefix', sa.String(length=4), nullable=False),
    sa.Column('year', sa.SmallInteger(), nullable=False),
    sa.Column('next_value', sa.Integer(), server_default=sa.text('1'), nullable=False),
    sa.PrimaryKeyConstraint('prefix', 'year', name=op.f('pk_folio_counters')),
    schema='core'
    )
    op.create_table('grade_audit',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('source', sa.String(length=10), nullable=False),
    sa.Column('task_id', sa.Integer(), nullable=True),
    sa.Column('kardex_id', sa.Integer(), nullable=True),
    sa.Column('student_code', sa.CHAR(length=9), nullable=False),
    sa.Column('old_grade', sa.SmallInteger(), nullable=True),
    sa.Column('new_grade', sa.SmallInteger(), nullable=True),
    sa.Column('changed_by', sa.CHAR(length=9), nullable=True),
    sa.Column('changed_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("source IN ('entrega', 'kardex')", name=op.f('ck_grade_audit_source')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_grade_audit')),
    schema='core'
    )
    op.create_index('ix_grade_audit_student_code', 'grade_audit', ['student_code', 'changed_at'], unique=False, schema='core')
    op.create_table('login_attempts',
    sa.Column('id', sa.BigInteger(), sa.Identity(always=False), nullable=False),
    sa.Column('user_code', sa.String(length=20), nullable=False),
    sa.Column('attempted_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('ip', postgresql.INET(), nullable=True),
    sa.Column('succeeded', sa.Boolean(), nullable=False),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_login_attempts')),
    schema='core'
    )
    op.create_index('ix_login_attempts_ip', 'login_attempts', ['ip', 'attempted_at'], unique=False, schema='core')
    op.create_index('ix_login_attempts_user_code', 'login_attempts', ['user_code', 'attempted_at'], unique=False, schema='core')
    op.create_table('careers',
    sa.Column('key', sa.String(length=10), nullable=False),
    sa.Column('name', sa.String(length=120), nullable=False),
    sa.Column('total_credits', sa.SmallInteger(), nullable=False),
    sa.Column('coordination_area_id', sa.SmallInteger(), nullable=False),
    sa.ForeignKeyConstraint(['coordination_area_id'], ['core.areas.id'], name=op.f('fk_careers_coordination_area_id')),
    sa.PrimaryKeyConstraint('key', name=op.f('pk_careers')),
    schema='acad'
    )
    op.create_table('course_prerequisites',
    sa.Column('course_key', sa.String(length=10), nullable=False),
    sa.Column('prerequisite_key', sa.String(length=10), nullable=False),
    sa.CheckConstraint('course_key <> prerequisite_key', name=op.f('ck_course_prerequisites_self')),
    sa.ForeignKeyConstraint(['course_key'], ['acad.courses.key'], name=op.f('fk_course_prerequisites_course_key')),
    sa.ForeignKeyConstraint(['prerequisite_key'], ['acad.courses.key'], name=op.f('fk_course_prerequisites_prerequisite_key')),
    sa.PrimaryKeyConstraint('course_key', 'prerequisite_key', name=op.f('pk_course_prerequisites')),
    schema='acad'
    )
    op.create_index('ix_course_prerequisites_prerequisite_key', 'course_prerequisites', ['prerequisite_key'], unique=False, schema='acad')
    op.create_table('request_types',
    sa.Column('type', sa.String(length=20), nullable=False),
    sa.Column('title', sa.String(length=60), nullable=False),
    sa.Column('description', sa.String(length=300), nullable=False),
    sa.Column('cost', sa.Numeric(precision=8, scale=2), nullable=False),
    sa.Column('processing_days', sa.SmallInteger(), nullable=False),
    sa.Column('area_id', sa.SmallInteger(), nullable=False),
    sa.Column('is_enabled', sa.Boolean(), server_default=sa.text('true'), nullable=False),
    sa.CheckConstraint("type IN ('constancia', 'kardex-certificado', 'alta-materia', 'baja-materia')", name=op.f('ck_request_types_type')),
    sa.CheckConstraint('cost >= 0', name=op.f('ck_request_types_cost')),
    sa.ForeignKeyConstraint(['area_id'], ['core.areas.id'], name=op.f('fk_request_types_area_id')),
    sa.PrimaryKeyConstraint('type', name=op.f('pk_request_types')),
    schema='adm'
    )
    op.create_table('users',
    sa.Column('code', sa.CHAR(length=9), nullable=False),
    sa.Column('name', sa.String(length=120), nullable=False),
    sa.Column('email', sa.String(length=254), nullable=True),
    sa.Column('password_hash', sa.String(length=255), nullable=True),
    sa.Column('area_id', sa.SmallInteger(), nullable=True),
    sa.Column('is_active', sa.Boolean(), server_default=sa.text('true'), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("code ~ '^[0-9]{9}$'", name=op.f('ck_users_code')),
    sa.CheckConstraint('password_hash IS NULL OR email IS NOT NULL', name=op.f('ck_users_email')),
    sa.ForeignKeyConstraint(['area_id'], ['core.areas.id'], name=op.f('fk_users_area_id')),
    sa.PrimaryKeyConstraint('code', name=op.f('pk_users')),
    schema='core'
    )
    op.create_index('uq_users_email', 'users', [sa.literal_column('lower(email)')], unique=True, schema='core', postgresql_where=sa.text('email IS NOT NULL'))
    op.create_table('class_groups',
    sa.Column('nrc', sa.CHAR(length=6), nullable=False),
    sa.Column('course_key', sa.String(length=10), nullable=False),
    sa.Column('section', sa.String(length=4), nullable=False),
    sa.Column('calendar', sa.CHAR(length=5), nullable=False),
    sa.Column('career_key', sa.String(length=10), nullable=False),
    sa.Column('professor_code', sa.CHAR(length=9), nullable=True),
    sa.Column('capacity', sa.SmallInteger(), nullable=False),
    sa.Column('origin', sa.String(length=10), server_default=sa.text("'oferta'"), nullable=False),
    sa.Column('lms_color', sa.String(length=10), server_default=sa.text("'blue'"), nullable=False),
    sa.Column('lms_description', sa.String(length=500), server_default=sa.text("''"), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("lms_color IN ('blue', 'emerald', 'violet', 'amber', 'rose', 'cyan')", name=op.f('ck_class_groups_color')),
    sa.CheckConstraint("nrc ~ '^[0-9]{6}$'", name=op.f('ck_class_groups_nrc')),
    sa.CheckConstraint("origin IN ('oferta', 'profesor')", name=op.f('ck_class_groups_origin')),
    sa.CheckConstraint("section ~ '^D[0-9]{2}$'", name=op.f('ck_class_groups_section')),
    sa.CheckConstraint('capacity BETWEEN 0 AND 200', name=op.f('ck_class_groups_capacity')),
    sa.ForeignKeyConstraint(['calendar'], ['acad.calendars.code'], name=op.f('fk_class_groups_calendar')),
    sa.ForeignKeyConstraint(['career_key'], ['acad.careers.key'], name=op.f('fk_class_groups_career_key')),
    sa.ForeignKeyConstraint(['course_key'], ['acad.courses.key'], name=op.f('fk_class_groups_course_key')),
    sa.ForeignKeyConstraint(['professor_code'], ['core.users.code'], name=op.f('fk_class_groups_professor_code')),
    sa.PrimaryKeyConstraint('nrc', name=op.f('pk_class_groups')),
    sa.UniqueConstraint('course_key', 'section', 'calendar', name=op.f('uq_class_groups_course_key')),
    schema='acad'
    )
    op.create_index('ix_class_groups_calendar', 'class_groups', ['calendar', 'course_key'], unique=False, schema='acad')
    op.create_index('ix_class_groups_professor_code', 'class_groups', ['professor_code', 'calendar'], unique=False, schema='acad')
    op.create_table('curriculum',
    sa.Column('career_key', sa.String(length=10), nullable=False),
    sa.Column('course_key', sa.String(length=10), nullable=False),
    sa.Column('semester', sa.SmallInteger(), nullable=False),
    sa.Column('area', sa.String(length=20), nullable=False),
    sa.CheckConstraint("area IN ('basica-comun', 'basica-particular', 'especializante', 'optativa')", name=op.f('ck_curriculum_area')),
    sa.CheckConstraint('semester BETWEEN 1 AND 10', name=op.f('ck_curriculum_semester')),
    sa.ForeignKeyConstraint(['career_key'], ['acad.careers.key'], name=op.f('fk_curriculum_career_key')),
    sa.ForeignKeyConstraint(['course_key'], ['acad.courses.key'], name=op.f('fk_curriculum_course_key')),
    sa.PrimaryKeyConstraint('career_key', 'course_key', name=op.f('pk_curriculum')),
    schema='acad'
    )
    op.create_table('student_profiles',
    sa.Column('code', sa.CHAR(length=9), nullable=False),
    sa.Column('career_key', sa.String(length=10), nullable=False),
    sa.Column('admission_calendar', sa.CHAR(length=5), nullable=False),
    sa.Column('current_semester', sa.SmallInteger(), nullable=False),
    sa.Column('status', sa.String(length=20), server_default=sa.text("'Activo'"), nullable=False),
    sa.Column('tutor_code', sa.CHAR(length=9), nullable=True),
    sa.CheckConstraint("status IN ('Activo', 'Baja temporal', 'Egresado')", name=op.f('ck_student_profiles_status')),
    sa.CheckConstraint('current_semester BETWEEN 1 AND 14', name=op.f('ck_student_profiles_semester')),
    sa.ForeignKeyConstraint(['admission_calendar'], ['acad.calendars.code'], name=op.f('fk_student_profiles_admission_calendar')),
    sa.ForeignKeyConstraint(['career_key'], ['acad.careers.key'], name=op.f('fk_student_profiles_career_key')),
    sa.ForeignKeyConstraint(['code'], ['core.users.code'], name=op.f('fk_student_profiles_code')),
    sa.ForeignKeyConstraint(['tutor_code'], ['core.users.code'], name=op.f('fk_student_profiles_tutor_code')),
    sa.PrimaryKeyConstraint('code', name=op.f('pk_student_profiles')),
    schema='acad'
    )
    op.create_index('ix_student_profiles_tutor_code', 'student_profiles', ['tutor_code'], unique=False, schema='acad')
    op.create_table('cases',
    sa.Column('id', sa.String(length=12), nullable=False),
    sa.Column('title', sa.String(length=120), nullable=False),
    sa.Column('topic_id', sa.SmallInteger(), nullable=False),
    sa.Column('priority', sa.String(length=8), nullable=False),
    sa.Column('status', sa.String(length=15), server_default=sa.text("'abierto'"), nullable=False),
    sa.Column('student_code', sa.CHAR(length=9), nullable=True),
    sa.Column('reported_by', sa.String(length=120), nullable=False),
    sa.Column('channel', sa.String(length=12), nullable=False),
    sa.Column('description', sa.String(length=2000), nullable=False),
    sa.Column('assignee_code', sa.CHAR(length=9), nullable=True),
    sa.Column('created_by', sa.CHAR(length=9), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('due_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('resolution', sa.String(length=1000), nullable=True),
    sa.CheckConstraint("channel IN ('ventanilla', 'correo', 'profesor', 'tutor', 'deteccion')", name=op.f('ck_cases_channel')),
    sa.CheckConstraint("id ~ '^CS-[0-9]{4}-[0-9]{4}$'", name=op.f('ck_cases_id')),
    sa.CheckConstraint("priority IN ('urgente', 'alta', 'media', 'baja')", name=op.f('ck_cases_priority')),
    sa.CheckConstraint("status <> 'resuelto' OR resolution IS NOT NULL", name=op.f('ck_cases_resolution')),
    sa.CheckConstraint("status IN ('abierto', 'en-seguimiento', 'resuelto')", name=op.f('ck_cases_status')),
    sa.ForeignKeyConstraint(['assignee_code'], ['core.users.code'], name=op.f('fk_cases_assignee_code')),
    sa.ForeignKeyConstraint(['created_by'], ['core.users.code'], name=op.f('fk_cases_created_by')),
    sa.ForeignKeyConstraint(['student_code'], ['core.users.code'], name=op.f('fk_cases_student_code')),
    sa.ForeignKeyConstraint(['topic_id'], ['adm.case_topics.id'], name=op.f('fk_cases_topic_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_cases')),
    schema='adm'
    )
    op.create_index('ix_cases_assignee_code', 'cases', ['assignee_code', 'status'], unique=False, schema='adm')
    op.create_index('ix_cases_status', 'cases', ['status', 'priority', 'due_at'], unique=False, schema='adm')
    op.create_index('ix_cases_student_code', 'cases', ['student_code'], unique=False, schema='adm', postgresql_where=sa.text('student_code IS NOT NULL'))
    op.create_table('auth_sessions',
    sa.Column('jti', sa.Uuid(), nullable=False),
    sa.Column('user_code', sa.CHAR(length=9), nullable=False),
    sa.Column('issued_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('revoked_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('ip', postgresql.INET(), nullable=True),
    sa.Column('user_agent', sa.String(length=300), nullable=True),
    sa.CheckConstraint('issued_at < expires_at', name=op.f('ck_auth_sessions_dates')),
    sa.ForeignKeyConstraint(['user_code'], ['core.users.code'], name=op.f('fk_auth_sessions_user_code'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('jti', name=op.f('pk_auth_sessions')),
    schema='core'
    )
    op.create_index('ix_auth_sessions_user_code', 'auth_sessions', ['user_code', 'expires_at'], unique=False, schema='core')
    op.create_table('user_roles',
    sa.Column('user_code', sa.CHAR(length=9), nullable=False),
    sa.Column('role', sa.String(length=10), nullable=False),
    sa.Column('is_primary', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.CheckConstraint("role IN ('alumno', 'profesor', 'admin')", name=op.f('ck_user_roles_role')),
    sa.ForeignKeyConstraint(['user_code'], ['core.users.code'], name=op.f('fk_user_roles_user_code'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('user_code', 'role', name=op.f('pk_user_roles')),
    schema='core'
    )
    op.create_index('uq_user_roles_primary', 'user_roles', ['user_code'], unique=True, schema='core', postgresql_where=sa.text('is_primary'))
    op.create_table('class_sessions',
    sa.Column('id', sa.Integer(), sa.Identity(always=False), nullable=False),
    sa.Column('nrc', sa.CHAR(length=6), nullable=False),
    sa.Column('weekday', sa.SmallInteger(), nullable=False),
    sa.Column('start_time', postgresql.TIME(precision=0), nullable=False),
    sa.Column('end_time', postgresql.TIME(precision=0), nullable=False),
    sa.Column('room', sa.String(length=60), nullable=False),
    sa.CheckConstraint("start_time < end_time AND start_time >= '07:00' AND end_time <= '21:00'", name=op.f('ck_class_sessions_time')),
    sa.CheckConstraint('weekday BETWEEN 1 AND 6', name=op.f('ck_class_sessions_weekday')),
    sa.ForeignKeyConstraint(['nrc'], ['acad.class_groups.nrc'], name=op.f('fk_class_sessions_nrc'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_class_sessions')),
    sa.UniqueConstraint('nrc', 'weekday', 'start_time', name=op.f('uq_class_sessions_nrc')),
    schema='acad'
    )
    op.create_table('kardex_entries',
    sa.Column('id', sa.Integer(), sa.Identity(always=False), nullable=False),
    sa.Column('student_code', sa.CHAR(length=9), nullable=False),
    sa.Column('course_key', sa.String(length=10), nullable=False),
    sa.Column('calendar', sa.CHAR(length=5), nullable=False),
    sa.Column('grade', sa.SmallInteger(), nullable=False),
    sa.Column('exam_type', sa.String(length=15), nullable=False),
    sa.Column('nrc', sa.CHAR(length=6), nullable=True),
    sa.CheckConstraint("exam_type IN ('ordinario', 'extraordinario')", name=op.f('ck_kardex_entries_exam_type')),
    sa.CheckConstraint('grade BETWEEN 0 AND 100', name=op.f('ck_kardex_entries_grade')),
    sa.ForeignKeyConstraint(['calendar'], ['acad.calendars.code'], name=op.f('fk_kardex_entries_calendar')),
    sa.ForeignKeyConstraint(['course_key'], ['acad.courses.key'], name=op.f('fk_kardex_entries_course_key')),
    sa.ForeignKeyConstraint(['nrc'], ['acad.class_groups.nrc'], name=op.f('fk_kardex_entries_nrc')),
    sa.ForeignKeyConstraint(['student_code'], ['core.users.code'], name=op.f('fk_kardex_entries_student_code')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_kardex_entries')),
    sa.UniqueConstraint('student_code', 'course_key', 'calendar', 'exam_type', name=op.f('uq_kardex_entries_student_code')),
    schema='acad'
    )
    op.create_table('case_events',
    sa.Column('id', sa.Integer(), sa.Identity(always=False), nullable=False),
    sa.Column('case_id', sa.String(length=12), nullable=False),
    sa.Column('kind', sa.String(length=12), nullable=False),
    sa.Column('at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('by_code', sa.CHAR(length=9), nullable=False),
    sa.Column('text', sa.String(length=1000), nullable=False),
    sa.CheckConstraint("kind IN ('creacion', 'nota', 'estado', 'prioridad', 'asignacion', 'compromiso')", name=op.f('ck_case_events_kind')),
    sa.ForeignKeyConstraint(['by_code'], ['core.users.code'], name=op.f('fk_case_events_by_code')),
    sa.ForeignKeyConstraint(['case_id'], ['adm.cases.id'], name=op.f('fk_case_events_case_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_case_events')),
    schema='adm'
    )
    op.create_index('ix_case_events_case_id', 'case_events', ['case_id', 'at'], unique=False, schema='adm')
    op.create_table('files',
    sa.Column('id', sa.Uuid(), server_default=sa.text('gen_random_uuid()'), nullable=False),
    sa.Column('name', sa.String(length=255), nullable=False),
    sa.Column('size_bytes', sa.Integer(), nullable=False),
    sa.Column('mime_type', sa.String(length=100), nullable=False),
    sa.Column('storage_key', sa.String(length=400), nullable=False),
    sa.Column('sha256', sa.LargeBinary(), nullable=True),
    sa.Column('kind', sa.String(length=10), nullable=False),
    sa.Column('owner_code', sa.CHAR(length=9), nullable=True),
    sa.Column('nrc', sa.CHAR(length=6), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("kind = 'plantilla' OR (kind = 'documento' AND owner_code IS NOT NULL) OR (kind IN ('material', 'entrega') AND nrc IS NOT NULL AND owner_code IS NOT NULL)", name=op.f('ck_files_scope')),
    sa.CheckConstraint("kind IN ('plantilla', 'material', 'entrega', 'documento')", name=op.f('ck_files_kind')),
    sa.CheckConstraint('octet_length(sha256) = 32', name=op.f('ck_files_sha256')),
    sa.CheckConstraint('size_bytes BETWEEN 0 AND 5242880', name=op.f('ck_files_size')),
    sa.ForeignKeyConstraint(['nrc'], ['acad.class_groups.nrc'], name=op.f('fk_files_nrc')),
    sa.ForeignKeyConstraint(['owner_code'], ['core.users.code'], name=op.f('fk_files_owner_code')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_files')),
    sa.UniqueConstraint('storage_key', name=op.f('uq_files_storage_key')),
    schema='lms'
    )
    op.create_index('ix_files_nrc', 'files', ['nrc', 'kind'], unique=False, schema='lms')
    op.create_table('tasks',
    sa.Column('id', sa.Integer(), sa.Identity(always=False), nullable=False),
    sa.Column('nrc', sa.CHAR(length=6), nullable=False),
    sa.Column('title', sa.String(length=120), nullable=False),
    sa.Column('description', sa.String(length=4000), nullable=False),
    sa.Column('mode', sa.String(length=10), nullable=False),
    sa.Column('category', sa.String(length=15), nullable=False),
    sa.Column('weight', sa.SmallInteger(), nullable=False),
    sa.Column('due_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('created_by', sa.CHAR(length=9), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("category IN ('Tarea', 'Práctica', 'Examen', 'Proyecto', 'Participación')", name=op.f('ck_tasks_category')),
    sa.CheckConstraint("mode IN ('online', 'presencial')", name=op.f('ck_tasks_mode')),
    sa.CheckConstraint('weight BETWEEN 0 AND 100', name=op.f('ck_tasks_weight')),
    sa.ForeignKeyConstraint(['created_by'], ['core.users.code'], name=op.f('fk_tasks_created_by')),
    sa.ForeignKeyConstraint(['nrc'], ['acad.class_groups.nrc'], name=op.f('fk_tasks_nrc')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_tasks')),
    schema='lms'
    )
    op.create_index('ix_tasks_nrc', 'tasks', ['nrc', 'due_at'], unique=False, schema='lms')
    op.create_table('requests',
    sa.Column('id', sa.String(length=13), nullable=False),
    sa.Column('student_code', sa.CHAR(length=9), nullable=False),
    sa.Column('type', sa.String(length=20), nullable=False),
    sa.Column('status', sa.String(length=12), server_default=sa.text("'enviada'"), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('document_file_id', sa.Uuid(), nullable=True),
    sa.CheckConstraint("id ~ '^TR-[0-9]{4}-[0-9]{5}$'", name=op.f('ck_requests_id')),
    sa.CheckConstraint("status IN ('enviada', 'en-revision', 'aprobada', 'rechazada', 'cancelada')", name=op.f('ck_requests_status')),
    sa.ForeignKeyConstraint(['document_file_id'], ['lms.files.id'], name=op.f('fk_requests_document_file_id')),
    sa.ForeignKeyConstraint(['student_code'], ['core.users.code'], name=op.f('fk_requests_student_code')),
    sa.ForeignKeyConstraint(['type'], ['adm.request_types.type'], name=op.f('fk_requests_type')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_requests')),
    schema='adm'
    )
    op.create_index('ix_requests_status', 'requests', ['status', 'type', 'created_at'], unique=False, schema='adm')
    op.create_index('ix_requests_student_code', 'requests', ['student_code', sa.literal_column('created_at DESC')], unique=False, schema='adm')
    op.create_table('announcements',
    sa.Column('id', sa.Integer(), sa.Identity(always=False), nullable=False),
    sa.Column('nrc', sa.CHAR(length=6), nullable=False),
    sa.Column('author_code', sa.CHAR(length=9), nullable=False),
    sa.Column('body', sa.String(length=2000), nullable=False),
    sa.Column('task_id', sa.Integer(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['author_code'], ['core.users.code'], name=op.f('fk_announcements_author_code')),
    sa.ForeignKeyConstraint(['nrc'], ['acad.class_groups.nrc'], name=op.f('fk_announcements_nrc')),
    sa.ForeignKeyConstraint(['task_id'], ['lms.tasks.id'], name=op.f('fk_announcements_task_id'), ondelete='SET NULL'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_announcements')),
    schema='lms'
    )
    op.create_index('ix_announcements_nrc', 'announcements', ['nrc', sa.literal_column('created_at DESC')], unique=False, schema='lms')
    op.create_table('submissions',
    sa.Column('task_id', sa.Integer(), nullable=False),
    sa.Column('student_code', sa.CHAR(length=9), nullable=False),
    sa.Column('comment', sa.String(length=500), nullable=True),
    sa.Column('submitted_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('grade', sa.SmallInteger(), nullable=True),
    sa.Column('feedback', sa.String(length=500), nullable=True),
    sa.Column('graded_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('graded_by', sa.CHAR(length=9), nullable=True),
    sa.CheckConstraint('(grade IS NULL AND graded_at IS NULL AND graded_by IS NULL) OR (grade IS NOT NULL AND graded_at IS NOT NULL AND graded_by IS NOT NULL)', name=op.f('ck_submissions_graded')),
    sa.CheckConstraint('grade BETWEEN 0 AND 100', name=op.f('ck_submissions_grade')),
    sa.CheckConstraint('submitted_at IS NOT NULL OR grade IS NOT NULL', name=op.f('ck_submissions_content')),
    sa.ForeignKeyConstraint(['graded_by'], ['core.users.code'], name=op.f('fk_submissions_graded_by')),
    sa.ForeignKeyConstraint(['student_code'], ['core.users.code'], name=op.f('fk_submissions_student_code')),
    sa.ForeignKeyConstraint(['task_id'], ['lms.tasks.id'], name=op.f('fk_submissions_task_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('task_id', 'student_code', name=op.f('pk_submissions')),
    schema='lms'
    )
    op.create_index('ix_submissions_student_code', 'submissions', ['student_code'], unique=False, schema='lms', postgresql_include=['grade', 'submitted_at'])
    op.create_table('task_attachments',
    sa.Column('task_id', sa.Integer(), nullable=False),
    sa.Column('file_id', sa.Uuid(), nullable=False),
    sa.ForeignKeyConstraint(['file_id'], ['lms.files.id'], name=op.f('fk_task_attachments_file_id')),
    sa.ForeignKeyConstraint(['task_id'], ['lms.tasks.id'], name=op.f('fk_task_attachments_task_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('task_id', 'file_id', name=op.f('pk_task_attachments')),
    schema='lms'
    )
    op.create_table('enrollments',
    sa.Column('nrc', sa.CHAR(length=6), nullable=False),
    sa.Column('student_code', sa.CHAR(length=9), nullable=False),
    sa.Column('status', sa.String(length=8), server_default=sa.text("'inscrito'"), nullable=False),
    sa.Column('source', sa.String(length=12), nullable=False),
    sa.Column('enrolled_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('dropped_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('request_id', sa.String(length=13), nullable=True),
    sa.CheckConstraint("(status = 'inscrito' AND dropped_at IS NULL) OR (status = 'baja' AND dropped_at IS NOT NULL)", name=op.f('ck_enrollments_drop')),
    sa.CheckConstraint("source IN ('inscripcion', 'profesor', 'alta')", name=op.f('ck_enrollments_source')),
    sa.CheckConstraint("status IN ('inscrito', 'baja')", name=op.f('ck_enrollments_status')),
    sa.ForeignKeyConstraint(['nrc'], ['acad.class_groups.nrc'], name=op.f('fk_enrollments_nrc')),
    sa.ForeignKeyConstraint(['request_id'], ['adm.requests.id'], name=op.f('fk_enrollments_request_id')),
    sa.ForeignKeyConstraint(['student_code'], ['core.users.code'], name=op.f('fk_enrollments_student_code')),
    sa.PrimaryKeyConstraint('nrc', 'student_code', name=op.f('pk_enrollments')),
    schema='acad'
    )
    op.create_index('ix_enrollments_student_code', 'enrollments', ['student_code', 'status'], unique=False, schema='acad', postgresql_include=['nrc'])
    op.create_table('request_document_details',
    sa.Column('request_id', sa.String(length=13), nullable=False),
    sa.Column('constancia_kind', sa.String(length=15), nullable=True),
    sa.Column('purpose', sa.String(length=120), nullable=False),
    sa.Column('copies', sa.SmallInteger(), nullable=False),
    sa.Column('format', sa.String(length=8), nullable=False),
    sa.CheckConstraint("constancia_kind IN ('estudios', 'calificaciones', 'horario')", name=op.f('ck_request_document_details_kind')),
    sa.CheckConstraint("format IN ('digital', 'impreso')", name=op.f('ck_request_document_details_format')),
    sa.CheckConstraint('copies BETWEEN 1 AND 3', name=op.f('ck_request_document_details_copies')),
    sa.ForeignKeyConstraint(['request_id'], ['adm.requests.id'], name=op.f('fk_request_document_details_request_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('request_id', name=op.f('pk_request_document_details')),
    schema='adm'
    )
    op.create_table('request_enrollment_details',
    sa.Column('request_id', sa.String(length=13), nullable=False),
    sa.Column('course_key', sa.String(length=10), nullable=False),
    sa.Column('nrc', sa.CHAR(length=6), nullable=False),
    sa.Column('reason', sa.String(length=500), nullable=False),
    sa.ForeignKeyConstraint(['course_key'], ['acad.courses.key'], name=op.f('fk_request_enrollment_details_course_key')),
    sa.ForeignKeyConstraint(['nrc'], ['acad.class_groups.nrc'], name=op.f('fk_request_enrollment_details_nrc')),
    sa.ForeignKeyConstraint(['request_id'], ['adm.requests.id'], name=op.f('fk_request_enrollment_details_request_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('request_id', name=op.f('pk_request_enrollment_details')),
    schema='adm'
    )
    op.create_index('ix_request_enrollment_details_nrc', 'request_enrollment_details', ['nrc'], unique=False, schema='adm')
    op.create_table('request_events',
    sa.Column('id', sa.Integer(), sa.Identity(always=False), nullable=False),
    sa.Column('request_id', sa.String(length=13), nullable=False),
    sa.Column('status', sa.String(length=12), nullable=False),
    sa.Column('at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('by_code', sa.CHAR(length=9), nullable=True),
    sa.Column('by_label', sa.String(length=120), nullable=False),
    sa.Column('note', sa.String(length=500), nullable=True),
    sa.CheckConstraint("status IN ('enviada', 'en-revision', 'aprobada', 'rechazada', 'cancelada')", name=op.f('ck_request_events_status')),
    sa.ForeignKeyConstraint(['by_code'], ['core.users.code'], name=op.f('fk_request_events_by_code')),
    sa.ForeignKeyConstraint(['request_id'], ['adm.requests.id'], name=op.f('fk_request_events_request_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_request_events')),
    schema='adm'
    )
    op.create_index('ix_request_events_request_id', 'request_events', ['request_id', 'at'], unique=False, schema='adm')
    op.create_table('submission_files',
    sa.Column('task_id', sa.Integer(), nullable=False),
    sa.Column('student_code', sa.CHAR(length=9), nullable=False),
    sa.Column('file_id', sa.Uuid(), nullable=False),
    sa.ForeignKeyConstraint(['file_id'], ['lms.files.id'], name=op.f('fk_submission_files_file_id')),
    sa.ForeignKeyConstraint(['task_id', 'student_code'], ['lms.submissions.task_id', 'lms.submissions.student_code'], name=op.f('fk_submission_files_task_id'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('task_id', 'student_code', 'file_id', name=op.f('pk_submission_files')),
    sa.UniqueConstraint('file_id', name=op.f('uq_submission_files_file_id')),
    schema='lms'
    )
    # ### end Alembic commands ###

    # 3. Funciones.
    op.execute(SET_UPDATED_AT)
    op.execute(NEXT_FOLIO)
    op.execute(AUDIT_GRADE)

    # 4. Triggers de updated_at.
    for table in UPDATED_AT_TABLES:
        name = table.split(".")[1]
        op.execute(
            f"CREATE TRIGGER trg_{name}_updated_at BEFORE UPDATE ON {table} "
            "FOR EACH ROW EXECUTE FUNCTION core.set_updated_at()"
        )

    # 5. Triggers de auditoría de calificaciones (AFTER: la fila ya es válida).
    for table in AUDITED_TABLES:
        name = table.split(".")[1]
        op.execute(
            f"CREATE TRIGGER trg_{name}_audit_grade AFTER INSERT OR UPDATE OF grade OR DELETE "
            f"ON {table} FOR EACH ROW EXECUTE FUNCTION core.audit_grade()"
        )

    # 6. Secuencia de NRC y vistas.
    op.execute(NRC_SEQUENCE)
    for _, ddl in VIEWS:
        op.execute(ddl)


def downgrade() -> None:
    """Deshace todo: vistas, secuencia, tablas, funciones y esquemas."""
    # Vistas y secuencia primero (dependen de las tablas).
    for name, _ in reversed(VIEWS):
        op.execute(f"DROP VIEW IF EXISTS {name}")
    op.execute("DROP SEQUENCE IF EXISTS acad.nrc_seq")

    # Tablas (los triggers se borran con ellas).
    op.drop_table('submission_files', schema='lms')
    op.drop_index('ix_request_events_request_id', table_name='request_events', schema='adm')
    op.drop_table('request_events', schema='adm')
    op.drop_index('ix_request_enrollment_details_nrc', table_name='request_enrollment_details', schema='adm')
    op.drop_table('request_enrollment_details', schema='adm')
    op.drop_table('request_document_details', schema='adm')
    op.drop_index('ix_enrollments_student_code', table_name='enrollments', schema='acad', postgresql_include=['nrc'])
    op.drop_table('enrollments', schema='acad')
    op.drop_table('task_attachments', schema='lms')
    op.drop_index('ix_submissions_student_code', table_name='submissions', schema='lms', postgresql_include=['grade', 'submitted_at'])
    op.drop_table('submissions', schema='lms')
    op.drop_index('ix_announcements_nrc', table_name='announcements', schema='lms')
    op.drop_table('announcements', schema='lms')
    op.drop_index('ix_requests_student_code', table_name='requests', schema='adm')
    op.drop_index('ix_requests_status', table_name='requests', schema='adm')
    op.drop_table('requests', schema='adm')
    op.drop_index('ix_tasks_nrc', table_name='tasks', schema='lms')
    op.drop_table('tasks', schema='lms')
    op.drop_index('ix_files_nrc', table_name='files', schema='lms')
    op.drop_table('files', schema='lms')
    op.drop_index('ix_case_events_case_id', table_name='case_events', schema='adm')
    op.drop_table('case_events', schema='adm')
    op.drop_table('kardex_entries', schema='acad')
    op.drop_table('class_sessions', schema='acad')
    op.drop_index('uq_user_roles_primary', table_name='user_roles', schema='core', postgresql_where=sa.text('is_primary'))
    op.drop_table('user_roles', schema='core')
    op.drop_index('ix_auth_sessions_user_code', table_name='auth_sessions', schema='core')
    op.drop_table('auth_sessions', schema='core')
    op.drop_index('ix_cases_student_code', table_name='cases', schema='adm', postgresql_where=sa.text('student_code IS NOT NULL'))
    op.drop_index('ix_cases_status', table_name='cases', schema='adm')
    op.drop_index('ix_cases_assignee_code', table_name='cases', schema='adm')
    op.drop_table('cases', schema='adm')
    op.drop_index('ix_student_profiles_tutor_code', table_name='student_profiles', schema='acad')
    op.drop_table('student_profiles', schema='acad')
    op.drop_table('curriculum', schema='acad')
    op.drop_index('ix_class_groups_professor_code', table_name='class_groups', schema='acad')
    op.drop_index('ix_class_groups_calendar', table_name='class_groups', schema='acad')
    op.drop_table('class_groups', schema='acad')
    op.drop_index('uq_users_email', table_name='users', schema='core', postgresql_where=sa.text('email IS NOT NULL'))
    op.drop_table('users', schema='core')
    op.drop_table('request_types', schema='adm')
    op.drop_index('ix_course_prerequisites_prerequisite_key', table_name='course_prerequisites', schema='acad')
    op.drop_table('course_prerequisites', schema='acad')
    op.drop_table('careers', schema='acad')
    op.drop_index('ix_login_attempts_user_code', table_name='login_attempts', schema='core')
    op.drop_index('ix_login_attempts_ip', table_name='login_attempts', schema='core')
    op.drop_table('login_attempts', schema='core')
    op.drop_index('ix_grade_audit_student_code', table_name='grade_audit', schema='core')
    op.drop_table('grade_audit', schema='core')
    op.drop_table('folio_counters', schema='core')
    op.drop_table('areas', schema='core')
    op.drop_table('case_topics', schema='adm')
    op.drop_table('courses', schema='acad')
    op.drop_index('uq_calendars_current', table_name='calendars', schema='acad', postgresql_where=sa.text('is_current'))
    op.drop_table('calendars', schema='acad')
    # ### end Alembic commands ###

    # Funciones y esquemas (ya vacíos).
    op.execute("DROP FUNCTION IF EXISTS core.audit_grade()")
    op.execute("DROP FUNCTION IF EXISTS core.next_folio(VARCHAR, SMALLINT)")
    op.execute("DROP FUNCTION IF EXISTS core.set_updated_at()")
    for schema in reversed(SCHEMAS):
        op.execute(f"DROP SCHEMA IF EXISTS {schema}")

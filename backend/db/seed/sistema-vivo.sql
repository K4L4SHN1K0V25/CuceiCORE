-- =============================================================================
-- Sistema vivo: suma al seed 100 alumnos matriculados, 30 profesores (10 también
-- administrativos) y 10 administrativos, con la actividad de un calendario en
-- curso: kardex, horarios, aula virtual, entregas, trámites, casos y registro.
--
-- Uso (después del seed; todo o nada, y se niega a correr dos veces):
--   docker cp backend/db/seed/sistema-vivo.sql cuceicore-db:/tmp/sistema-vivo.sql
--   docker exec cuceicore-db psql -U cuceicore -d cuceicore -v ON_ERROR_STOP=1 -f /tmp/sistema-vivo.sql
-- Después, el contenido de entregas y constancias (el SQL no puede escribir en disco):
--   docker cp backend/db/seed/sistema-vivo-archivos.py cuceicore-backend:/tmp/sistema-vivo-archivos.py
--   docker exec -e PYTHONPATH=/app cuceicore-backend python /tmp/sistema-vivo-archivos.py
-- `python -m app.db.seed --reset` borra estos datos: hay que volver a correr ambos.
-- En producción lo carga la API sola al desplegar (app/db/sistema_vivo.py); allá no hay
-- disco persistente, así que entregas y constancias de este script no se pueden descargar.
--
-- Cuentas: alumnos 2YY100NNN · profesores 3100000NN (del 01 al 10 también administrativos) ·
-- administrativos 3200000NN. Cada cuenta, incluidas las 6 del seed base, tiene contraseña
-- propia: aquí solo está su hash; el texto vive en docs/cuentas-sistema-vivo.html (fuera de git).
--
-- Decisiones:
--   - Fechas relativas a now(): el calendario siempre se ve "en curso".
--   - setseed: el mismo resultado en cada corrida sobre el mismo seed.
--   - Cada semestre es una cohorte con secciones matutina (D11) y vespertina
--     (D12); quien recursa va a la sección del turno contrario y por eso no
--     choca. Del 5.º en adelante hay una sola sección, con turnos alternados
--     para que el recurse del semestre anterior tampoco choque.
--   - Sin credenciales: su trámite exige fotos reales de identificación.
-- =============================================================================
BEGIN;

SET LOCAL TIME ZONE 'America/Mexico_City';
-- Dos arranques simultáneos de la API en Vercel: el segundo espera y luego ve que ya se cargó.
SELECT pg_advisory_xact_lock(2026110301);
-- Los datos de prueba no deben llenar la bitácora de calificaciones.
SET LOCAL app.skip_grade_audit = 'on';
SELECT setseed(0.2026);

-- Entero aleatorio entre lo y hi (ambos incluidos).
CREATE FUNCTION pg_temp.rnd(lo INT, hi INT) RETURNS INT LANGUAGE sql AS
  $$ SELECT lo + floor(random() * (hi - lo + 1))::int $$;

-- Calificación válida a partir del nivel del alumno y un ruido normal.
CREATE FUNCTION pg_temp.grade(level NUMERIC, spread NUMERIC) RETURNS SMALLINT LANGUAGE sql AS
  $$ SELECT greatest(35, least(100, round(random_normal(level::float8, spread::float8))))::smallint $$;

-- Quita acentos y espacios para armar correos.
CREATE FUNCTION pg_temp.ascii(t TEXT) RETURNS TEXT LANGUAGE sql AS
  $$ SELECT replace(translate(lower(t), 'áéíóúüñ', 'aeiouun'), ' ', '') $$;

-- Solicitud con su línea de tiempo (mismo ciclo que admin.resolve): devuelve el folio.
CREATE FUNCTION pg_temp.new_request(p_student CHAR(9), p_type TEXT, p_status TEXT, p_at TIMESTAMPTZ,
                                    p_admin CHAR(9), p_note TEXT) RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  v_id    TEXT := 'TR-' || extract(year FROM now()) || '-' ||
                  lpad(core.next_folio('TR', extract(year FROM now())::smallint)::text, 5, '0');
  v_name  TEXT := (SELECT name FROM core.users WHERE code = p_student);
  v_admin TEXT := (SELECT name FROM core.users WHERE code = p_admin);
  v_review TIMESTAMPTZ := p_at + interval '1 day';
  v_final  TIMESTAMPTZ := v_review + interval '1 day' * pg_temp.rnd(1, 2);
BEGIN
  -- updated_at se fija al insertar: el trigger set_updated_at solo actúa en UPDATE.
  INSERT INTO adm.requests (id, student_code, type, status, created_at, updated_at)
  VALUES (v_id, p_student, p_type, p_status, p_at, CASE p_status
    WHEN 'enviada' THEN p_at WHEN 'cancelada' THEN p_at + interval '5 hours'
    WHEN 'en-revision' THEN v_review ELSE v_final END);
  INSERT INTO adm.request_events (request_id, status, at, by_code, by_label)
  VALUES (v_id, 'enviada', p_at, p_student, v_name);
  IF p_status = 'cancelada' THEN
    INSERT INTO adm.request_events (request_id, status, at, by_code, by_label)
    VALUES (v_id, 'cancelada', p_at + interval '5 hours', p_student, v_name);
  ELSIF p_status <> 'enviada' THEN
    INSERT INTO adm.request_events (request_id, status, at, by_code, by_label)
    VALUES (v_id, 'en-revision', v_review, p_admin, v_admin);
    IF p_status <> 'en-revision' THEN
      INSERT INTO adm.request_events (request_id, status, at, by_code, by_label, note)
      VALUES (v_id, p_status, v_final, p_admin, v_admin, p_note);
    END IF;
  END IF;
  RETURN v_id;
END $$;

CREATE TEMP TABLE sv_student (code CHAR(9) PRIMARY KEY, name TEXT, semester INT, shift INT, level NUMERIC) ON COMMIT DROP;
CREATE TEMP TABLE sv_prof (code CHAR(9) PRIMARY KEY, name TEXT, mixed BOOLEAN) ON COMMIT DROP;
CREATE TEMP TABLE sv_admin (code CHAR(9) PRIMARY KEY, name TEXT, area TEXT) ON COMMIT DROP;
CREATE TEMP TABLE sv_group (nrc CHAR(6) PRIMARY KEY, course_key TEXT, course_name TEXT, semester INT, shift INT,
                            pair INT, hour INT, professor CHAR(9)) ON COMMIT DROP;

DO $$
DECLARE
  -- Tope de seguridad y catálogos de nombres.
  women TEXT[] := ARRAY['María Fernanda','Daniela','Sofía','Valentina','Camila','Regina','Ximena','Andrea','Paola','Natalia',
    'Renata','Lucía','Fernanda','Alejandra','Mariana','Karla','Itzel','Jimena','Montserrat','Diana',
    'Gabriela','Elena','Carolina','Ana Paula','Frida','Brenda','Citlali','Abril','Melissa','Rocío'];
  men TEXT[] := ARRAY['José Luis','Miguel Ángel','Luis Fernando','Carlos','Emiliano','Santiago','Diego','Mateo','Sebastián','Leonardo',
    'Ángel','Iván','Eduardo','Óscar','Rodrigo','Alan','Bruno','Kevin','Omar','Julio César',
    'Adrián','Tomás','Ulises','Gerardo','Hugo','Raúl','Martín','Saúl','Pablo','Axel'];
  lasts TEXT[] := ARRAY['Aguilar','Alcaraz','Arellano','Ávila','Barajas','Becerra','Cárdenas','Casillas','Cervantes','Contreras',
    'Cortés','De la Cruz','Delgado','Díaz','Domínguez','Escobedo','Espinoza','Estrada','Figueroa','Flores',
    'Gallegos','García','González','Guerrero','Gutiérrez','Hernández','Herrera','Jiménez','Lara','León',
    'López','Macías','Martínez','Medina','Mejía','Mendoza','Mora','Morales','Muñoz','Ochoa',
    'Orozco','Pérez','Preciado','Quintero','Ramos','Reyes','Robles','Rodríguez','Romero','Rubio',
    'Salazar','Sánchez','Sandoval','Serrano','Tapia','Torres','Valencia','Vargas','Velázquez','Zúñiga'];
  -- Calendarios en orden: quien va en el semestre S ingresó en calendars[9 - S].
  calendars TEXT[] := ARRAY['2023A','2023B','2024A','2024B','2025A','2025B','2026A','2026B'];
  -- Alumnos por semestre (suman 100): las generaciones nuevas son más grandes.
  cohort INT[] := ARRAY[18,16,15,13,12,10,9,7];
  -- Áreas de los 10 mixtos y de los 10 administrativos.
  mixed_areas TEXT[] := ARRAY['coordinacion-inco','coordinacion-inco','coordinacion-inco','coordinacion-inco','tutorias',
    'tutorias','tutorias','control-escolar','dep-computacion','dep-computacion'];
  admin_areas TEXT[] := ARRAY['control-escolar','control-escolar','control-escolar','control-escolar','control-escolar',
    'control-escolar','coordinacion-inco','coordinacion-inco','tutorias','tutorias'];
  -- Actividades de cada grupo: título, modo, categoría, ponderación, día de entrega relativo a hoy,
  -- archivo. Suman 90 %: el profesor aún puede agregar una actividad de hasta 10 %.
  tasks TEXT[] := ARRAY[
    ['Tarea 1: conceptos fundamentales','online','Tarea','10','-45','tarea1'],
    ['Práctica 1: ejercicio guiado','online','Práctica','10','-32','practica1'],
    ['Examen parcial 1','presencial','Examen','20','-21',''],
    ['Tarea 2: análisis de casos','online','Tarea','10','-9','tarea2'],
    ['Práctica 2: implementación','online','Práctica','10','1','practica2'],
    ['Examen parcial 2','presencial','Examen','15','18',''],
    ['Proyecto final','online','Proyecto','15','30','proyecto']];
  colors TEXT[] := ARRAY['blue','emerald','violet','amber','rose','cyan'];
  purposes TEXT[] := ARRAY['Trámite de beca','Solicitud de empleo','Prácticas profesionales','Servicio social','Trámite ante el IMSS','Movilidad estudiantil','Visa de estudiante','Crédito educativo'];
  -- Tipos de las solicitudes generales, en la proporción con la que llegan.
  req_types TEXT[] := ARRAY['constancia-estudios','constancia-horario','kardex-certificado','constancia-calificaciones','constancia-beca',
    'recuperacion-nip','constancia-ficha','uniqueid','copia-acta','aclaracion-estatus','constancia-estudios','recuperacion-nip',
    'copia-certificado','constancia-horario','baja-voluntaria','copia-dictamen'];
  -- Casos: área, tema, título, descripción, canal.
  case_rows TEXT[] := ARRAY[
    ['control-escolar','Corrección de calificación','Calificación capturada con error','El alumno reporta una diferencia entre su calificación final y la que aparece en su kardex.','ventanilla'],
    ['control-escolar','Error en kardex','Materia duplicada en el kardex','Aparece dos veces la misma materia en el historial del alumno y afecta su promedio.','correo'],
    ['control-escolar','Actualización de datos personales','Corrección de nombre en el expediente','El nombre registrado no coincide con el acta de nacimiento; el alumno entregó copia.','ventanilla'],
    ['control-escolar','Adeudo o bloqueo','Adeudo de biblioteca impide constancias','El sistema muestra un adeudo que el alumno afirma ya haber liquidado.','ventanilla'],
    ['control-escolar','Revalidación o equivalencia','Equivalencia de materia cursada en otro centro','El alumno solicita revisar la equivalencia de una materia de su carrera anterior.','correo'],
    ['coordinacion','Choque de horario','Choque entre recurse y carga regular','El alumno no puede acomodar la materia que recursa con su carga del semestre.','alumno'],
    ['coordinacion','Cambio de grupo','Cambio de sección por trabajo','El alumno comenzó a trabajar por las mañanas y pide cambiarse a la sección vespertina.','correo'],
    ['coordinacion','Carga académica excepcional','Solicitud de carga mayor a la regular','El alumno pide autorización para cursar una materia adicional este calendario.','ventanilla'],
    ['coordinacion','Queja sobre un curso','Retraso en la publicación de calificaciones','Los representantes del grupo reportan que no se han publicado calificaciones de dos actividades.','correo'],
    ['coordinacion','Riesgo de baja por reglamento','Riesgo de artículo 33 por materia reprobada','La materia reprobada podría colocar al alumno en artículo 33 si no la acredita este calendario.','deteccion'],
    ['tutorias','Riesgo académico','Promedio en descenso durante el calendario','La detección temprana marcó entregas faltantes y calificaciones por debajo de 60.','deteccion'],
    ['tutorias','Riesgo académico','Entregas faltantes en varias materias','El profesor avisa que el alumno dejó de entregar actividades desde el primer parcial.','profesor'],
    ['tutorias','Seguimiento de tutoría','Plan de regularización','El tutor acordó con el alumno un plan para recuperar la materia reprobada.','tutor'],
    ['tutorias','Situación personal o de salud','Ausencias por motivos de salud','El alumno entregó justificante médico y pide apoyo para ponerse al corriente.','alumno'],
    ['tutorias','Orientación de trayectoria','Orientación para elegir especialidad','El alumno solicita orientación sobre las materias especializantes del siguiente calendario.','tutor'],
    ['coordinacion','Carga académica excepcional','Baja de carga por trabajo de tiempo completo','El alumno solicita orientación para reducir materias sin perder su estatus de regular.','ventanilla']];
  feedback_good TEXT[] := ARRAY['Excelente trabajo, muy bien argumentado.','Muy completo y con buena presentación.','Sobresaliente; se nota el dominio del tema.'];
  feedback_mid  TEXT[] := ARRAY['Buen trabajo, cuida el formato de las referencias.','Correcto, pero faltó profundizar en las conclusiones.','Cumple; revisa los casos de prueba.'];
  feedback_low  TEXT[] := ARRAY['Suficiente, pero con errores de procedimiento. Revisa la retroalimentación en clase.','Faltaron varios puntos de la rúbrica.','Incompleto; acércate en asesoría para mejorar.'];
  comments TEXT[] := ARRAY['Adjunto mi entrega, profe.','Tuve dudas con el último punto, lo comento en clase.','Entrego la versión final.','Quedo atento a sus comentarios.'];

  i INT; j INT; k INT; sem INT; sh INT; c RECORD; st RECORD; g RECORD; t RECORD; s RECORD;
  v_code CHAR(9); v_name TEXT; v_first TEXT; v_l1 TEXT; v_l2 TEXT; v_nrc CHAR(6); v_prof CHAR(9); v_title TEXT;
  v_hour INT; v_room TEXT; v_id INT; v_jitter INT; v_due TIMESTAMPTZ; v_at TIMESTAMPTZ; v_sub TIMESTAMPTZ;
  v_grade SMALLINT; v_feedback TEXT; v_file UUID; v_folio TEXT; v_type TEXT; v_status TEXT; v_note TEXT; v_admin CHAR(9);
  v_cat TEXT; v_days INT; v_window INT; v_student CHAR(9); v_assignee CHAR(9); v_case TEXT; v_creator CHAR(9);
  v_opt TEXT; v_msg TEXT; v_ans TEXT; v_a_nrc CHAR(6); v_b_nrc CHAR(6); v_key TEXT;
BEGIN
  -- Evita duplicar los datos y exige el seed base.
  IF EXISTS (SELECT 1 FROM core.users WHERE code = '310000001') THEN
    RAISE EXCEPTION 'El sistema vivo ya está cargado (usa python -m app.db.seed --reset para empezar de cero).';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM acad.careers WHERE key = 'INCO') THEN
    RAISE EXCEPTION 'Falta el seed base: corre primero python -m app.db.seed.';
  END IF;

  -- Calendarios para que quien va en 7.º y 8.º tenga historial completo.
  INSERT INTO acad.calendars (code, starts_on, ends_on) VALUES
    ('2023A', '2023-01-15', '2023-06-30'), ('2023B', '2023-08-15', '2023-12-15')
  ON CONFLICT (code) DO NOTHING;

  -- ------------------------------------------------------------------ Personal
  FOR i IN 1..30 LOOP
    v_code := '3100000' || lpad(i::text, 2, '0');
    v_first := CASE WHEN i % 2 = 0 THEN women[(i * 3) % 30 + 1] ELSE men[(i * 3) % 30 + 1] END;
    v_l1 := lasts[(i * 17) % 60 + 1];
    v_l2 := lasts[(i * 23 + 9) % 60 + 1];
    v_title := CASE WHEN i % 2 = 0 THEN (ARRAY['Dra.','Mtra.','Ing.'])[i % 3 + 1] ELSE (ARRAY['Dr.','Mtro.','Ing.'])[i % 3 + 1] END;
    v_name := v_title || ' ' || v_first || ' ' || v_l1 || ' ' || v_l2;
    INSERT INTO core.users (code, name, email, password_hash, area_id, mobile_phone, created_at)
    VALUES (v_code, v_name,
            'cuceicore.' || pg_temp.ascii(split_part(v_first, ' ', 1)) || '.' || pg_temp.ascii(v_l1) || '.' || v_code || '@gmail.com',
            NULL,  -- la contraseña se asigna al final del script
            (SELECT id FROM core.areas WHERE code = CASE WHEN i <= 10 THEN mixed_areas[i] ELSE 'dep-computacion' END),
            '33' || (10000000 + i * 271828)::text, now() - interval '200 days');
    INSERT INTO core.user_roles (user_code, role, is_primary) VALUES (v_code, 'profesor', true);
    IF i <= 10 THEN
      INSERT INTO core.user_roles (user_code, role, is_primary) VALUES (v_code, 'admin', false);
      INSERT INTO sv_admin VALUES (v_code, v_name, mixed_areas[i]);
    END IF;
    INSERT INTO sv_prof VALUES (v_code, v_name, i <= 10);
  END LOOP;

  FOR i IN 1..10 LOOP
    v_code := '3200000' || lpad(i::text, 2, '0');
    v_first := CASE WHEN i % 2 = 0 THEN men[(i * 7) % 30 + 1] ELSE women[(i * 7) % 30 + 1] END;
    v_l1 := lasts[(i * 31 + 4) % 60 + 1];
    v_l2 := lasts[(i * 37 + 2) % 60 + 1];
    v_name := 'Lic. ' || v_first || ' ' || v_l1 || ' ' || v_l2;
    INSERT INTO core.users (code, name, email, password_hash, area_id, created_at)
    VALUES (v_code, v_name,
            'cuceicore.' || pg_temp.ascii(split_part(v_first, ' ', 1)) || '.' || pg_temp.ascii(v_l1) || '.' || v_code || '@gmail.com',
            NULL, (SELECT id FROM core.areas WHERE code = admin_areas[i]), now() - interval '300 days');
    INSERT INTO core.user_roles (user_code, role, is_primary) VALUES (v_code, 'admin', true);
    INSERT INTO sv_admin VALUES (v_code, v_name, admin_areas[i]);
  END LOOP;

  -- ------------------------------------------------------------------ Oferta del calendario en curso
  FOR sem IN 1..8 LOOP
    FOREACH sh IN ARRAY CASE WHEN sem <= 4 THEN ARRAY[1, 2] WHEN sem % 2 = 1 THEN ARRAY[1] ELSE ARRAY[2] END LOOP
      FOR c IN SELECT cu.course_key, co.name, row_number() OVER (ORDER BY cu.course_key)::int - 1 AS idx
                 FROM acad.curriculum cu JOIN acad.courses co ON co.key = cu.course_key
                WHERE cu.career_key = 'INCO' AND cu.semester = sem ORDER BY cu.course_key LOOP
        v_nrc := nextval('acad.nrc_seq')::text;
        -- 6 materias = 3 horas × 2 pares de días; el turno fija las horas.
        j := c.idx % 2;                  -- 0: lunes y miércoles, 1: martes y jueves
        k := c.idx / 2;                  -- 0, 1 o 2: bloque de dos horas
        v_hour := CASE sh WHEN 1 THEN 7 ELSE 13 END + k * 2;
        -- Profesor con menos carga que no tenga otro grupo en ese bloque (los mixtos llevan menos).
        SELECT p.code INTO v_prof FROM sv_prof p
         WHERE NOT EXISTS (SELECT 1 FROM sv_group g2 WHERE g2.professor = p.code AND g2.shift = sh AND g2.pair = j AND g2.hour = k)
         ORDER BY (SELECT count(*) FROM sv_group g3 WHERE g3.professor = p.code) + CASE WHEN p.mixed THEN 2 ELSE 0 END, random()
         LIMIT 1;
        INSERT INTO acad.class_groups (nrc, course_key, section, calendar, career_key, professor_code, capacity, origin,
                                       lms_color, lms_description, assignment_status, lms_opened_at, created_at)
        VALUES (v_nrc, c.course_key, CASE sh WHEN 1 THEN 'D11' ELSE 'D12' END, '2026B', 'INCO', v_prof, 30, 'oferta',
                colors[pg_temp.rnd(1, 6)], 'Curso de ' || c.name || '. Revisa aquí avisos, actividades y calificaciones.',
                'aceptada', now() - interval '80 days', now() - interval '130 days');
        -- Aula de la cohorte: sus sesiones no se traslapan entre sí, así que el aula no choca.
        v_room := CASE WHEN c.course_key LIKE 'CC%' AND c.idx % 3 = 0
                       THEN 'Módulo T · Laboratorio ' || (sem * 10 + sh) ELSE 'Módulo T · Aula ' || (sem * 10 + sh) END;
        INSERT INTO acad.class_sessions (nrc, weekday, start_time, end_time, room)
        SELECT v_nrc, d + j, make_time(v_hour, 0, 0), make_time(v_hour + 1, 55, 0), v_room FROM unnest(ARRAY[1, 3]) d;
        INSERT INTO sv_group VALUES (v_nrc, c.course_key, c.name, sem, sh, j, k, v_prof);
      END LOOP;
    END LOOP;
  END LOOP;

  -- ------------------------------------------------------------------ Alumnos con su kardex e inscripción
  i := 0;
  FOR sem IN 1..8 LOOP
    FOR j IN 1..cohort[sem] LOOP
      i := i + 1;
      v_code := '2' || substr(calendars[9 - sem], 3, 2) || '1' || lpad(i::text, 5, '0');
      v_first := CASE WHEN i % 2 = 0 THEN women[(i * 7) % 30 + 1] ELSE men[(i * 7) % 30 + 1] END;
      v_l1 := lasts[(i * 13) % 60 + 1];
      v_l2 := lasts[(i * 29 + 11 + i / 60 * 7) % 60 + 1];  -- el salto evita repetir nombre completo tras 60 alumnos
      v_name := v_first || ' ' || v_l1 || ' ' || v_l2;
      sh := CASE WHEN sem <= 4 THEN j % 2 + 1 WHEN sem % 2 = 1 THEN 1 ELSE 2 END;
      INSERT INTO core.users (code, name, email, password_hash, mobile_phone, created_at)
      VALUES (v_code, v_name,
              'cuceicore.' || pg_temp.ascii(split_part(v_first, ' ', 1)) || '.' || pg_temp.ascii(v_l1) || '.' || v_code || '@gmail.com',
              NULL, '33' || (20000000 + i * 314159)::text, now() - interval '100 days');
      INSERT INTO core.user_roles (user_code, role, is_primary) VALUES (v_code, 'alumno', true);
      INSERT INTO acad.student_profiles (code, career_key, admission_calendar, current_semester, status, tutor_code)
      VALUES (v_code, 'INCO', calendars[9 - sem], sem, 'Activo', '3100000' || lpad((i % 30 + 1)::text, 2, '0'));
      INSERT INTO sv_student VALUES (v_code, v_name, sem, sh, greatest(62, least(98, round(random_normal(81, 9)::numeric, 1))));
    END LOOP;
  END LOOP;

  FOR st IN SELECT * FROM sv_student ORDER BY code LOOP
    -- Historial: un reprobado se regulariza con extraordinario en el mismo calendario para que
    -- los prerrequisitos sigan cumpliéndose; solo en el último calendario puede quedar reprobado.
    FOR k IN 1..st.semester - 1 LOOP
      FOR c IN SELECT course_key FROM acad.curriculum WHERE career_key = 'INCO' AND semester = k ORDER BY course_key LOOP
        v_grade := pg_temp.grade(st.level, 8);
        INSERT INTO acad.kardex_entries (student_code, course_key, calendar, grade, exam_type)
        VALUES (st.code, c.course_key, calendars[8 - st.semester + k], v_grade, 'ordinario');
        IF v_grade < 60 AND (k < st.semester - 1 OR random() < 0.4) THEN
          INSERT INTO acad.kardex_entries (student_code, course_key, calendar, grade, exam_type)
          VALUES (st.code, c.course_key, calendars[8 - st.semester + k], pg_temp.rnd(60, 74), 'extraordinario');
        END IF;
      END LOOP;
    END LOOP;

    -- Carga: materias del semestre con prerrequisitos aprobados + recurse en el turno contrario.
    INSERT INTO acad.enrollments (nrc, student_code, source, enrolled_at, lms_joined_at)
    SELECT g2.nrc, st.code, 'inscripcion', now() - interval '95 days' + random() * interval '10 days',
           now() - interval '78 days' + random() * interval '5 days'
      FROM sv_group g2
     WHERE (g2.semester = st.semester AND g2.shift = st.shift
            AND NOT EXISTS (SELECT 1 FROM acad.course_prerequisites p
                             WHERE p.course_key = g2.course_key
                               AND NOT EXISTS (SELECT 1 FROM acad.kardex_entries ke
                                                WHERE ke.student_code = st.code AND ke.course_key = p.prerequisite_key AND ke.grade >= 60)))
        OR (g2.shift = 3 - st.shift
            AND EXISTS (SELECT 1 FROM acad.kardex_entries ke WHERE ke.student_code = st.code AND ke.course_key = g2.course_key)
            AND NOT EXISTS (SELECT 1 FROM acad.kardex_entries ke WHERE ke.student_code = st.code AND ke.course_key = g2.course_key AND ke.grade >= 60));
  END LOOP;

  -- ------------------------------------------------------------------ Registro de 2026B (ya cerrado)
  v_admin := '320000001';
  INSERT INTO acad.registration_windows (calendar, label, opens_at, closes_at, created_by, created_at)
  VALUES ('2026B', 'Registro general', now() - interval '100 days', now() - interval '88 days', v_admin, now() - interval '110 days')
  RETURNING id INTO v_window;
  INSERT INTO acad.window_releases (window_id, nrc, seats) SELECT v_window, nrc, 25 FROM sv_group;
  -- Turnos con las reglas de offer.rank_students: promedio y créditos; sin promedio, por rifa.
  WITH ranked AS (
    SELECT sp.code,
           (SELECT round(avg(ke.grade), 2) FROM acad.kardex_entries ke WHERE ke.student_code = sp.code) AS avg_grade,
           (SELECT approved_credits FROM acad.vw_student_progress vp WHERE vp.student_code = sp.code) AS credits,
           floor(random() * 1000000)::int AS ticket
      FROM acad.student_profiles sp WHERE sp.status = 'Activo'
  ), ordered AS (
    SELECT *, row_number() OVER (ORDER BY avg_grade DESC NULLS LAST, credits DESC, CASE WHEN avg_grade IS NULL THEN ticket END, code)::int AS pos
      FROM ranked
  )
  INSERT INTO acad.registration_turns (calendar, student_code, position, average, raffle, opens_at)
  SELECT '2026B', code, pos, avg_grade, CASE WHEN avg_grade IS NULL THEN ticket END,
         now() - interval '100 days' + interval '30 minutes' * ((pos - 1) / 10)
    FROM ordered;
  INSERT INTO core.notifications (user_code, kind, title, body, href, created_at, read_at)
  SELECT student_code, 'turno', 'Ya tienes turno de registro',
         'Lugar ' || position || ', ' || CASE WHEN average IS NULL THEN 'asignado por rifa' ELSE 'por tu promedio de ' || average END || '. Entra a Armar horario para agendar.',
         '/alumno/registro', now() - interval '104 days', now() - interval '101 days'
    FROM acad.registration_turns WHERE calendar = '2026B' AND student_code IN (SELECT code FROM sv_student);

  -- Invitaciones sin aceptar: 6 alumnos de primer ingreso aún no se unen a un aula.
  FOR st IN SELECT * FROM sv_student WHERE semester = 1 ORDER BY code LIMIT 6 LOOP
    SELECT g2.* INTO g FROM sv_group g2 JOIN acad.enrollments e ON e.nrc = g2.nrc
     WHERE e.student_code = st.code ORDER BY g2.course_key OFFSET (right(st.code, 1)::int % 5) LIMIT 1;
    UPDATE acad.enrollments SET lms_joined_at = NULL WHERE nrc = g.nrc AND student_code = st.code;
    INSERT INTO core.notifications (user_code, kind, title, body, href, created_at)
    VALUES (st.code, 'invitacion', 'Invitación a ' || g.course_name,
            (SELECT name FROM sv_prof WHERE code = g.professor) || ' abrió el aula de la clase. Acepta la invitación para unirte.',
            '/alumno/clases', now() - interval '3 days');
  END LOOP;

  -- ------------------------------------------------------------------ Movimientos de inscripción
  -- Cambios de sección: baja del grupo propio y alta en la otra sección (turno contrario: no choca).
  j := 0;
  FOR st IN SELECT s2.* FROM sv_student s2
             WHERE s2.semester BETWEEN 2 AND 4
               AND NOT EXISTS (SELECT 1 FROM acad.enrollments e JOIN sv_group g2 ON g2.nrc = e.nrc
                                WHERE e.student_code = s2.code AND g2.shift <> s2.shift)
             ORDER BY right(s2.code, 3) LIMIT 9 LOOP
    j := j + 1;
    SELECT g2.* INTO g FROM sv_group g2 JOIN acad.enrollments e ON e.nrc = g2.nrc AND e.student_code = st.code ORDER BY g2.course_key LIMIT 1;
    SELECT nrc INTO v_b_nrc FROM sv_group WHERE course_key = g.course_key AND shift = 3 - st.shift;
    v_admin := (SELECT code FROM sv_admin WHERE area = 'coordinacion-inco' ORDER BY code OFFSET j % 4 LIMIT 1);
    v_at := date_trunc('day', now()) - interval '1 day' * (2 + j * 3) + interval '10 hours';
    v_status := CASE WHEN j <= 5 THEN 'aprobada' WHEN j <= 7 THEN 'enviada' WHEN j = 8 THEN 'en-revision' ELSE 'rechazada' END;
    v_folio := pg_temp.new_request(st.code, 'baja-materia', v_status, v_at, v_admin,
      CASE v_status WHEN 'aprobada' THEN 'Baja aplicada a tu horario.' WHEN 'rechazada' THEN 'Se venció el plazo de baja de este calendario.' END);
    INSERT INTO adm.request_enrollment_details VALUES (v_folio, g.course_key, g.nrc, 'Me cambié de turno por trabajo y necesito liberar esta sección.');
    IF v_status = 'aprobada' THEN
      UPDATE acad.enrollments SET status = 'baja', dropped_at = v_at + interval '3 days', request_id = v_folio
       WHERE nrc = g.nrc AND student_code = st.code;
      -- Alta en la otra sección: aprobada en 3 casos y por resolver en 2.
      v_status := CASE WHEN j <= 3 THEN 'aprobada' ELSE 'enviada' END;
      v_folio := pg_temp.new_request(st.code, 'alta-materia', v_status, v_at + interval '4 hours', v_admin,
        CASE WHEN v_status = 'aprobada' THEN 'Alta aplicada. Acepta la invitación al aula.' END);
      INSERT INTO adm.request_enrollment_details VALUES (v_folio, g.course_key, v_b_nrc, 'Solicito inscribirme en la otra sección por cambio de turno.');
      IF v_status = 'aprobada' THEN
        INSERT INTO acad.enrollments (nrc, student_code, source, enrolled_at, request_id, lms_joined_at)
        VALUES (v_b_nrc, st.code, 'alta', v_at + interval '3 days', v_folio, v_at + interval '4 days');
      END IF;
    END IF;
  END LOOP;

  -- ------------------------------------------------------------------ Aula virtual
  FOR g IN SELECT * FROM sv_group ORDER BY nrc LOOP
    v_jitter := g.nrc::int % 5;
    -- Bienvenida al abrir el tablón.
    INSERT INTO lms.announcements (nrc, author_code, body, created_at)
    VALUES (g.nrc, g.professor, '¡Bienvenidos a ' || g.course_name || '! Aquí publicaré avisos y actividades. Revisen el temario y las fechas de entrega.',
            now() - interval '79 days');

    FOR i IN 1..array_length(tasks, 1) LOOP
      v_due := date_trunc('day', now()) + interval '1 day' * (tasks[i][5]::int + v_jitter) + interval '23 hours 59 minutes';
      INSERT INTO lms.tasks (nrc, title, description, mode, category, weight, due_at, created_by, created_at, updated_at)
      VALUES (g.nrc, tasks[i][1], tasks[i][1] || ' de ' || g.course_name || '. ' ||
              CASE WHEN tasks[i][2] = 'online' THEN 'Sube tu archivo en PDF antes de la fecha límite.' ELSE 'Se aplica de forma presencial en el horario de clase.' END,
              tasks[i][2], tasks[i][3], tasks[i][4]::smallint, v_due, g.professor,
              least(now(), v_due - interval '14 days'), least(now(), v_due - interval '14 days'))
      RETURNING id INTO v_id;

      -- Aviso automático igual al de teacher.create_task, para las actividades recientes.
      IF i IN (4, 5) THEN
        INSERT INTO lms.announcements (nrc, author_code, body, task_id, created_at)
        VALUES (g.nrc, g.professor, 'Nueva actividad publicada: «' || tasks[i][1] || '» (' || tasks[i][3] || ', ' || tasks[i][4] || ' %). Revisa los detalles en Trabajo de clase.',
                v_id, least(now(), v_due - interval '14 days'));
      END IF;

      -- Actividades futuras: nadie ha entregado (la práctica 2 sí tiene entregas adelantadas).
      CONTINUE WHEN i > 5;

      FOR s IN SELECT st2.code, st2.level FROM sv_student st2 JOIN acad.enrollments e ON e.student_code = st2.code
                WHERE e.nrc = g.nrc AND e.status = 'inscrito' AND e.lms_joined_at IS NOT NULL ORDER BY st2.code LOOP
        -- Quien va mal falta más; los exámenes casi siempre se presentan.
        CONTINUE WHEN random() < CASE WHEN i = 3 THEN 0.03 WHEN s.level < 70 THEN 0.22 ELSE 0.04 END;
        CONTINUE WHEN i = 5 AND random() > 0.35;

        v_sub := NULL;
        IF tasks[i][2] = 'online' THEN
          -- El 7 % entrega tarde; el resto, en los días previos (nunca en el futuro).
          v_sub := least(now() - interval '1 hour',
                         CASE WHEN random() < 0.07 THEN v_due + interval '1 hour' * pg_temp.rnd(2, 40)
                              ELSE v_due - interval '1 hour' * pg_temp.rnd(2, 96) END);
        END IF;

        -- Se califican las pasadas; la tarea 2 solo si el profesor ya revisó (la mitad de los grupos).
        v_grade := NULL; v_at := NULL; v_feedback := NULL;
        IF i <= 3 OR (i = 4 AND g.nrc::int % 2 = 0) THEN
          v_grade := pg_temp.grade(s.level - CASE WHEN i = 3 THEN 3 ELSE 0 END, CASE WHEN i = 3 THEN 10 ELSE 7 END);
          v_at := CASE WHEN i = 4 THEN now() - interval '1 hour' * pg_temp.rnd(3, 60) ELSE v_due + interval '1 day' * pg_temp.rnd(3, 8) END;
          IF tasks[i][2] = 'online' THEN
            v_feedback := CASE WHEN v_grade >= 90 THEN feedback_good[pg_temp.rnd(1, 3)]
                               WHEN v_grade >= 70 THEN feedback_mid[pg_temp.rnd(1, 3)]
                               ELSE feedback_low[pg_temp.rnd(1, 3)] END;
          END IF;
        END IF;

        INSERT INTO lms.submissions (task_id, student_code, comment, submitted_at, grade, feedback, graded_at, graded_by)
        VALUES (v_id, s.code, CASE WHEN v_sub IS NOT NULL AND random() < 0.15 THEN comments[pg_temp.rnd(1, 4)] END,
                v_sub, v_grade, v_feedback, v_at, CASE WHEN v_grade IS NOT NULL THEN g.professor END);

        -- El contenido del archivo lo escribe sistema-vivo-archivos.py (también su tamaño y huella).
        IF v_sub IS NOT NULL THEN
          v_file := gen_random_uuid();
          INSERT INTO lms.files (id, name, size_bytes, mime_type, storage_key, kind, owner_code, nrc, created_at)
          VALUES (v_file, tasks[i][6] || '_' || s.code || '.pdf', 0, 'application/pdf',
                  'entregas/' || g.nrc || '/' || v_id || '/' || s.code || '/' || v_file, 'entrega', s.code, g.nrc, v_sub);
          INSERT INTO lms.submission_files (task_id, student_code, file_id) VALUES (v_id, s.code, v_file);
        END IF;
      END LOOP;
    END LOOP;

    -- Recordatorio cercano a la próxima entrega.
    INSERT INTO lms.announcements (nrc, author_code, body, created_at)
    VALUES (g.nrc, g.professor, 'Recordatorio: esta semana cierra la Práctica 2. Si tienen dudas, las vemos en la siguiente sesión.',
            now() - interval '1 hour' * pg_temp.rnd(4, 60));
  END LOOP;

  -- ------------------------------------------------------------------ Asignaciones en curso
  -- Grupos extra sin aula, en viernes y sábado (no chocan con la carga de lunes a jueves):
  -- 4 esperan respuesta, 2 tienen propuesta pendiente y 2 ya se aceptaron sin tablón.
  i := 0;
  FOREACH v_key IN ARRAY ARRAY['CC504','CC604','CC703','CC704','CC800','CC804','CC805','HU700'] LOOP
    i := i + 1;
    v_nrc := nextval('acad.nrc_seq')::text;
    v_prof := '3100000' || lpad((10 + i)::text, 2, '0');
    v_hour := 7 + ((i - 1) % 6) * 2;
    v_days := CASE WHEN i <= 6 THEN 5 ELSE 6 END;
    v_room := 'Módulo T · Aula 90';
    v_status := CASE WHEN i <= 4 THEN 'pendiente' WHEN i <= 6 THEN 'propuesta' ELSE 'aceptada' END;
    v_title := (SELECT name FROM acad.courses WHERE key = v_key);
    INSERT INTO acad.class_groups (nrc, course_key, section, calendar, career_key, professor_code, capacity, origin,
                                   assignment_status, created_at)
    VALUES (v_nrc, v_key, 'D21', '2026B', 'INCO', v_prof, 25, 'oferta', v_status, now() - interval '2 days');
    INSERT INTO acad.class_sessions (nrc, weekday, start_time, end_time, room)
    VALUES (v_nrc, v_days, make_time(v_hour, 0, 0), make_time(v_hour + 1, 55, 0), v_room);
    INSERT INTO core.notifications (user_code, kind, title, body, href, created_at, read_at)
    VALUES (v_prof, 'asignacion', 'Nuevo grupo asignado: ' || v_title, 'Sección D21. Revisa el horario y acéptalo o propón otro.',
            '/profesor/asignaciones', now() - interval '2 days', CASE WHEN i > 4 THEN now() - interval '1 day' END);
    IF v_status = 'propuesta' THEN
      -- Propone el mismo día más tarde: sin choques de profesor ni de aula.
      INSERT INTO acad.group_proposals (nrc, professor_code, sessions, note, created_at)
      VALUES (v_nrc, v_prof, jsonb_build_array(jsonb_build_object('day', 5, 'start', '19:00', 'end', '20:55', 'room', 'Módulo T · Aula ' || (90 + i))),
              'Por la mañana tengo asesorías; ¿podría ser al final de la tarde?', now() - interval '1 day');
      INSERT INTO core.notifications (user_code, kind, title, body, href, created_at)
      SELECT a.code, 'propuesta', 'Propuesta de horario: ' || v_title || ' D21',
             (SELECT name FROM sv_prof WHERE code = v_prof) || ' propone otro horario. Por la mañana tengo asesorías; ¿podría ser al final de la tarde?',
             '/admin/oferta?vista=propuestas', now() - interval '1 day'
        FROM sv_admin a;
    END IF;
  END LOOP;

  -- ------------------------------------------------------------------ Trámites generales
  FOR i IN 1..60 LOOP
    v_type := req_types[(i - 1) % array_length(req_types, 1) + 1];
    SELECT code INTO v_student FROM sv_student ORDER BY random() LIMIT 1;
    v_days := greatest(0, (60 - i) * 2 / 3);
    v_at := least(now() - interval '30 minutes', date_trunc('day', now()) - interval '1 day' * v_days + interval '1 hour' * pg_temp.rnd(9, 17));
    v_cat := (SELECT category FROM adm.request_types WHERE type = v_type);
    v_admin := (SELECT code FROM sv_admin WHERE area IN ('control-escolar', 'coordinacion-inco') ORDER BY random() LIMIT 1);
    -- El estado depende de la antigüedad: lo reciente sigue en la bandeja.
    v_status := CASE WHEN v_days < 3 THEN 'enviada' WHEN v_days < 7 THEN 'en-revision'
                     WHEN random() < 0.08 THEN 'cancelada' WHEN random() < 0.18 THEN 'rechazada' ELSE 'aprobada' END;
    v_note := NULL; v_opt := NULL; v_msg := NULL;
    IF v_cat = 'documento' THEN
      v_note := CASE v_status
        WHEN 'aprobada' THEN CASE WHEN v_type LIKE 'copia-%' THEN 'Lista para recoger en ventanilla de Control Escolar.' ELSE 'Documento disponible para descarga.' END
        WHEN 'rechazada' THEN (ARRAY['Tienes un adeudo pendiente en la Biblioteca. Regulariza tu situación y vuelve a solicitar.',
                                     'No se identificó tu pago. Verifica la referencia y vuelve a solicitar.'])[pg_temp.rnd(1, 2)] END;
    ELSE
      v_opt := CASE v_type WHEN 'aclaracion-estatus' THEN 'articulo-34' WHEN 'recuperacion-nip' THEN 'olvido'
                           WHEN 'baja-voluntaria' THEN 'temporal' ELSE 'nuevo' END;
      v_msg := CASE v_type
        WHEN 'aclaracion-estatus' THEN 'SIIAU me marca en artículo 34 y ya acredité la materia; pido revisar mi estatus.'
        WHEN 'recuperacion-nip' THEN 'No recuerdo mi NIP de SIIAU y necesito consultar mi orden de pago.'
        WHEN 'baja-voluntaria' THEN 'Por motivos laborales pido baja temporal durante el siguiente calendario.'
        ELSE 'Necesito activar mi UNIQUEID para acceder a los servicios en línea.' END;
      v_ans := CASE v_type
        WHEN 'aclaracion-estatus' THEN 'Se revisó tu expediente y se actualizó tu estatus a activo.'
        WHEN 'recuperacion-nip' THEN 'Tu NIP se restableció; revisa tu correo institucional.'
        WHEN 'baja-voluntaria' THEN 'Tu baja temporal quedó registrada para el siguiente calendario.'
        ELSE 'Tu UNIQUEID ya está activo; revisa tu correo.' END;
      v_note := CASE v_status WHEN 'aprobada' THEN v_ans WHEN 'rechazada' THEN 'Falta documentación de respaldo. Acude a ventanilla y vuelve a solicitar.' END;
    END IF;
    v_folio := pg_temp.new_request(v_student, v_type, v_status, v_at, v_admin, v_note);
    IF v_cat = 'documento' THEN
      INSERT INTO adm.request_document_details VALUES (v_folio, purposes[pg_temp.rnd(1, 8)], pg_temp.rnd(1, 2),
        CASE WHEN v_type LIKE 'copia-%' OR random() < 0.3 THEN 'impreso' ELSE 'digital' END);
    ELSE
      INSERT INTO adm.request_inquiry_details VALUES (v_folio, v_opt, v_msg);
    END IF;
  END LOOP;

  -- ------------------------------------------------------------------ Casos con bitácora
  FOR i IN 1..24 LOOP
    j := (i - 1) % array_length(case_rows, 1) + 1;
    -- Los casos de riesgo van a quien tiene nivel bajo; los demás, a cualquier alumno.
    SELECT code, name INTO st FROM sv_student
     ORDER BY CASE WHEN case_rows[j][1] = 'tutorias' OR case_rows[j][5] = 'deteccion' THEN level END NULLS LAST, random() LIMIT 1;
    v_days := i * 2;
    v_at := now() - interval '1 day' * v_days - interval '1 hour' * pg_temp.rnd(1, 8);
    v_status := CASE WHEN v_days <= 12 THEN 'abierto' WHEN v_days <= 30 THEN 'en-seguimiento' ELSE 'resuelto' END;
    v_cat := CASE case_rows[j][1] WHEN 'control-escolar' THEN 'control-escolar' WHEN 'coordinacion' THEN 'coordinacion-inco' ELSE 'tutorias' END;
    v_creator := (SELECT code FROM sv_admin WHERE area = v_cat ORDER BY random() LIMIT 1);
    -- Lo más nuevo puede seguir sin responsable.
    v_assignee := CASE WHEN v_days <= 4 THEN NULL ELSE v_creator END;
    v_case := 'CS-' || extract(year FROM now()) || '-' || lpad(core.next_folio('CS', extract(year FROM now())::smallint)::text, 4, '0');
    INSERT INTO adm.cases (id, title, topic_id, priority, status, student_code, reported_by, channel, description, assignee_code,
                           created_by, created_at, updated_at, due_at, resolution)
    VALUES (v_case, case_rows[j][3],
            (SELECT id FROM adm.case_topics WHERE category = case_rows[j][1] AND name = case_rows[j][2]),
            (ARRAY['urgente','alta','media','media','baja'])[i % 5 + 1], v_status, st.code,
            CASE case_rows[j][5] WHEN 'deteccion' THEN 'Detección temprana' WHEN 'profesor' THEN (SELECT name FROM sv_prof ORDER BY random() LIMIT 1) ELSE st.name END,
            case_rows[j][5], case_rows[j][4], v_assignee, v_creator, v_at,
            -- Fecha del último registro de la bitácora que se inserta abajo.
            v_at + CASE v_status WHEN 'resuelto' THEN interval '9 days' WHEN 'en-seguimiento' THEN interval '4 days'
                                 ELSE CASE WHEN v_assignee IS NULL THEN interval '0' ELSE interval '2 hours' END END,
            date_trunc('day', v_at) + interval '14 days 23 hours 59 minutes',
            CASE WHEN v_status = 'resuelto' THEN 'Se atendió con el alumno y el área responsable; queda registrado en su expediente.' END);
    INSERT INTO adm.case_events (case_id, kind, at, by_code, text)
    VALUES (v_case, 'creacion', v_at, v_creator, 'Caso registrado (' || case_rows[j][5] || ').');
    IF v_assignee IS NOT NULL THEN
      INSERT INTO adm.case_events (case_id, kind, at, by_code, text)
      VALUES (v_case, 'asignacion', v_at + interval '2 hours', v_creator, 'Asignado a ' || (SELECT name FROM sv_admin WHERE code = v_assignee) || '.');
    END IF;
    IF v_status <> 'abierto' THEN
      INSERT INTO adm.case_events (case_id, kind, at, by_code, text)
      VALUES (v_case, 'estado', v_at + interval '1 day', v_creator, 'Pasó a seguimiento.'),
             (v_case, 'nota', v_at + interval '4 days', v_creator, 'Se habló con el alumno y se pidió la documentación de respaldo.');
    END IF;
    IF v_status = 'resuelto' THEN
      INSERT INTO adm.case_events (case_id, kind, at, by_code, text)
      VALUES (v_case, 'estado', v_at + interval '9 days', v_creator, 'Resuelto: se atendió con el alumno y el área responsable.');
    END IF;
  END LOOP;
END $$;

-- Contraseña propia de cada cuenta (hash Argon2id). También reemplaza las del seed base.
UPDATE core.users u SET password_hash = v.hash
  FROM (VALUES
  ('201987654', '$argon2id$v=19$m=65536,t=3,p=4$23Zm/xTKmUOHgOWSrxYhCA$f4cVgn3IAZ4TuKF3O/TMqh6JFRv3/4IwAGR9+YTop4E'),
  ('205123456', '$argon2id$v=19$m=65536,t=3,p=4$HGrQJ/jp8C7Z4ZTnZkS1hA$grfYzShXPDWhuPOXvrqcPCfnNBT59vj5oxFqYCbSLD8'),
  ('208765432', '$argon2id$v=19$m=65536,t=3,p=4$7+ZEW0kfldjXx8ofEkqfnQ$6aDgid6gOnC0nhjhqO7tKxmR6ikoA+u/vb0hNC5sLps'),
  ('219345678', '$argon2id$v=19$m=65536,t=3,p=4$1xBxwXBuG3/CX4ftayFbRQ$qMf8ELhOVsv5Ja76z7QSnBKnMccmzy43g8O/wZvsEFA'),
  ('220456789', '$argon2id$v=19$m=65536,t=3,p=4$ulL3FwtMub0zYE4E/o91iA$8uFolnbLnU22MeA3n/j1r1aj0w8+lUMh40OfvUDgAWo'),
  ('223100085', '$argon2id$v=19$m=65536,t=3,p=4$ZebtrTuwFASkCZxocQUYLg$EUN+hIuRj5nN0TM56ftU48BJLDLKuJZsuBn5bNWkZDY'),
  ('223100086', '$argon2id$v=19$m=65536,t=3,p=4$t6/4eCY2D0VofdC1lRmyqg$h1Ar56v6iIlY0NHjGWoK8yRMFnEWoywTTXgCYeLjV7k'),
  ('223100087', '$argon2id$v=19$m=65536,t=3,p=4$d/ZgzwImYff8X1kD1QJezw$u+Baxo8YwgeM2QjPEgtyE65i8TcvWL1N+ir4dWTtbX0'),
  ('223100088', '$argon2id$v=19$m=65536,t=3,p=4$Wbh4utvtuTMZMEfM19qP2A$s3gcd6UiJGas04ZsMnqPRiV8QyrkDyVVccoCulU+WY8'),
  ('223100089', '$argon2id$v=19$m=65536,t=3,p=4$AJf8Gv6fzHVtgMDnM6diAA$hGNm6VbmF6xVot4UGtsI/KQeQAhRHvntPQG79kqIa0s'),
  ('223100090', '$argon2id$v=19$m=65536,t=3,p=4$qMUkebqWLGamqdHjLfUT4g$2hSXmUp8TjItgO2E/n+R6EoIw4j+iUVjr1tTV3ffVSo'),
  ('223100091', '$argon2id$v=19$m=65536,t=3,p=4$prvouO9mqXLVNmfhyrjYBQ$dWcmrBp750fR/bLKdT9RCZvFV6u1rqfPIcZqYxhE+dI'),
  ('223100092', '$argon2id$v=19$m=65536,t=3,p=4$uvXJPCHpZB22YtS4lsZyLA$3QjVV0njTWqqzELO0lzFpXsYxqr8/qefT8IZ2OvajVA'),
  ('223100093', '$argon2id$v=19$m=65536,t=3,p=4$9UCp3yxACS4AmOoHnpE2ZQ$3Syttg5VXtNfwnjGY6/f4WCquFky2A1KcYqDhZ5jDBg'),
  ('223100094', '$argon2id$v=19$m=65536,t=3,p=4$qhgXxAvTtEEukprLvSeLVw$DsZjfTZ4izKe4iQjABwhit99j6K1/r8CiHH2hfe/muY'),
  ('223100095', '$argon2id$v=19$m=65536,t=3,p=4$HOIUnOzQ1N8PFt7P7hoDDg$GGa9lyGX46Cf5tf7ieVB2g3qpGzYtSmVOEtfY42CrrI'),
  ('223100096', '$argon2id$v=19$m=65536,t=3,p=4$e7QiW+Wi4ruSXvvajGWYfw$TuRAHqn3ZCRuUXA7WyaFkq2B8niBP9CQgRnZ1vEO26w'),
  ('223100097', '$argon2id$v=19$m=65536,t=3,p=4$bviWjUXO237jWKU+cGOvwQ$b2E7wOcyLaBxYmApg2Rc/X+mhXOAtvUlnOAPIl0Q68c'),
  ('223100098', '$argon2id$v=19$m=65536,t=3,p=4$uwn9n7CsbsAeVd+XNqNegg$eJtrMe74byGQ/fzen4WnDAI6EeuvCXoeXPiOSbviVyE'),
  ('223100099', '$argon2id$v=19$m=65536,t=3,p=4$nMZXk7LvvxCgX1BLj6Tehw$pEFaianRoL9CFoVCafvDZw1XXnf3rTIxqU3c3cjVVUk'),
  ('223100100', '$argon2id$v=19$m=65536,t=3,p=4$b2g5VNjpKgibIX+9AB8Irw$o+NZo953HOCLdvTS6pGTBh3FieIuC18vq+uYFgat2Aw'),
  ('224100063', '$argon2id$v=19$m=65536,t=3,p=4$f4e5NeHTcpBbRWg96B46lg$JJZroaPcChlEsRwrpN9lgeLBiav7ig8nm8juXJojNwk'),
  ('224100064', '$argon2id$v=19$m=65536,t=3,p=4$pWPVpsgPvrX8nkzMocl4xw$BZuiURytrTmwomYvE2nw5+ZdC8qV5BtApSHKsHpdKrY'),
  ('224100065', '$argon2id$v=19$m=65536,t=3,p=4$uCJqtCT2vdy46IPaR0W1fA$fHy6C1xQV7edukIllI43aykeYA6oUsZXo7saN1b8Rt8'),
  ('224100066', '$argon2id$v=19$m=65536,t=3,p=4$8OKO3ATnt+U87vkYuz3I1Q$iKbA9bDNK8X/I+r8SKk/LXhkN7grpKJe6EalR15M8IQ'),
  ('224100067', '$argon2id$v=19$m=65536,t=3,p=4$AMOHTlLocI47KmccOFgZow$5p8gGROBce3CWFPXgt5rjVlO//JJhNw1MAZ1WvAJ8jQ'),
  ('224100068', '$argon2id$v=19$m=65536,t=3,p=4$DWHZgWXQ4XAcCfKETaHPoQ$gxgxWb70sD4XBwvGmYiREJ7aZOOKdueeR7EwP1ZWw60'),
  ('224100069', '$argon2id$v=19$m=65536,t=3,p=4$SdQRyaG8MLnkok4cBZ4QVg$+zX1jNqNhlet4Lx1rIa4ffQP2/LnN5yk+mGuVFs16g4'),
  ('224100070', '$argon2id$v=19$m=65536,t=3,p=4$1wghwdqUH/vssNmsaSs/wA$tYkkpQDRpio8w4OGafKb4scXXiQv5RWkPhxyF8vy1Tk'),
  ('224100071', '$argon2id$v=19$m=65536,t=3,p=4$/xv2YKq+NlsENgpKFg3K4w$xNCvJDMVBBSd5OOWZVcy1qshEaAeCIkv13plktfo+yY'),
  ('224100072', '$argon2id$v=19$m=65536,t=3,p=4$OYZxPK1MqeRevk6vmZ6shQ$zP3/+VdkndF+qRCzGFFSL0SWDMB8bBJdE5vxNzHf7wA'),
  ('224100073', '$argon2id$v=19$m=65536,t=3,p=4$fdEdsnzNXUqs3NUdcDzFoQ$s4T0x6IjqFtLnulpVJhwNnXay9rroUgBGjlqc7m5IxE'),
  ('224100074', '$argon2id$v=19$m=65536,t=3,p=4$Th1kYKQ8Zb19NX7Iuf756Q$NDnbwbEMNnNt3yQSNrVwpuIQhTqCuLfNcvUWoDB6vjE'),
  ('224100075', '$argon2id$v=19$m=65536,t=3,p=4$EccozFOSa7dlcGdkNLhlzA$ifeASH4BjDZFKhUTCbqSMOMXKnqMyXL3kYlga7oEY6M'),
  ('224100076', '$argon2id$v=19$m=65536,t=3,p=4$qKeD9kLbkCVggKO1o6HMLQ$CKsXCqEo0TFap6lBS91axqEeU1tCqzSPoqR9DpG5wHE'),
  ('224100077', '$argon2id$v=19$m=65536,t=3,p=4$Vo+phaz76QesT9hA4OMzMA$M+xeDedjGloXLHet7sMpycEwqVlV94Cg3ZVmYAOaiT8'),
  ('224100078', '$argon2id$v=19$m=65536,t=3,p=4$Z7le8iLJ/Qb5VhvPDP/k5g$mxkNRUfrceVWaHQ9wunLS/Q7UBsobFp3cy2C9y5ald0'),
  ('224100079', '$argon2id$v=19$m=65536,t=3,p=4$/1EqwuCLH9NxHN7K4YApYA$zOG7mw/NVZDo+OwXqfIRDhUUCpDPolwC/Zv7Zgbm+Qc'),
  ('224100080', '$argon2id$v=19$m=65536,t=3,p=4$KnDemQi5LXGGSNRJlHt+BQ$wmbzdtfFvdKCUWUviA9daDX2OYbEOZeBXimVeNHD9NU'),
  ('224100081', '$argon2id$v=19$m=65536,t=3,p=4$InlwIuW9CDcYi9U1jfX6Ow$mz1hlGR++qcsRhLVAdYIU8RJ0sa9O95ToWsKKMY3/5o'),
  ('224100082', '$argon2id$v=19$m=65536,t=3,p=4$mTAxUeP0xwQDauk5jioiOg$m2mLKCw7vyBooyvufk8QPvBjSM3pK4Kk4IuN2kepBms'),
  ('224100083', '$argon2id$v=19$m=65536,t=3,p=4$j5Px55z4w9dUIo+tQnF/GQ$XVZnaQ2pLZIfkiyaz1BrMPFG+7v2D9KXLBhFMtxC58c'),
  ('224100084', '$argon2id$v=19$m=65536,t=3,p=4$8ArIyh6h7FOsJCjZ0dnXbQ$+LhOj80P9VZnM4FA3E4OEEwpIa/I7jAqC05kKXApGJo'),
  ('225100035', '$argon2id$v=19$m=65536,t=3,p=4$Alj2ez8xsCizdpTX46h3Yw$22DFE9SBvRM/gKUOu1XOx2bEvFdInevjpofjPJhjtiw'),
  ('225100036', '$argon2id$v=19$m=65536,t=3,p=4$MOH4Rf2QIEfuNjGkcZIFcA$iUDuSPvqyKojuuxL/PYrmlPJlrMh39J5zKncMUMV5hI'),
  ('225100037', '$argon2id$v=19$m=65536,t=3,p=4$Fbh+b+j+vn47FEzJmI53sQ$7HPJIWakiZ77E4KOWHDVuj1iUR4Dib7bpymjt8NOv2Q'),
  ('225100038', '$argon2id$v=19$m=65536,t=3,p=4$jxXpVJYKNJDNxyWWeaXZ2w$DAa329+E68p8lHM0eKlZeCYiS7hur1dBuoMe3Pol0uw'),
  ('225100039', '$argon2id$v=19$m=65536,t=3,p=4$mx1uzfVaC/LkcALT8pq9Hg$dSBRpsnZePYa6sCnL/p7mLGhb7VmCD6pYudosWzZKIY'),
  ('225100040', '$argon2id$v=19$m=65536,t=3,p=4$K4QE+KUZgslFn8+L1y8BYw$apbR3s6hK3aRdMztKdNXIAwrsfgalrA2WqRn7/1Rm/g'),
  ('225100041', '$argon2id$v=19$m=65536,t=3,p=4$F0HjBBxyMllDRLv9jB9Mlg$MqJg5EVo+iS8Tz9Y+duKltbAe/TilCREWkZ/+F/ufVE'),
  ('225100042', '$argon2id$v=19$m=65536,t=3,p=4$zZVjZxCcVvfI8QJast85JA$BrzVCcE4ZtWmEwMsgVQHO/1Y/p2BweV+lmcQX8HLmy4'),
  ('225100043', '$argon2id$v=19$m=65536,t=3,p=4$8E96w8YnUiXRiBjTiuGr1Q$a1zXk0KOtU/9/RMG/ep24XFAEbBca5KxAKkR4DtwfrI'),
  ('225100044', '$argon2id$v=19$m=65536,t=3,p=4$GwWyfNVgfcZgsU3HJa+idQ$UZZg40uBfqJdMzGF+nKMmjob/0IfLxulFo1dJucuc38'),
  ('225100045', '$argon2id$v=19$m=65536,t=3,p=4$z2EXooTRva07/sOJa2imFw$hPwNUuTlaTFkqbKuj32VIrRglTi7GCOBY2e0tiJ7FEk'),
  ('225100046', '$argon2id$v=19$m=65536,t=3,p=4$5gQsmVsrzjy9N9qfj4nYYg$5nXFOVradGcnV2OcShle9ijIGUs3I7YodjAk2vugjTc'),
  ('225100047', '$argon2id$v=19$m=65536,t=3,p=4$t4i7udRBiEwmjQQnigCnxQ$u7GQQdryCM2+jd/A4s8yr5u3fzVRSf7rqVXCXYMsOvg'),
  ('225100048', '$argon2id$v=19$m=65536,t=3,p=4$N4oeUML7Ac1c6laQM2JZSg$xlx1Hrs7TFesvtIkYzeNJ6ljhcFRUshgLtb+1i89Htc'),
  ('225100049', '$argon2id$v=19$m=65536,t=3,p=4$jylUQFGPC7FF/bOpIjtpiQ$72UGNvat5pu71tVj7P8xA1qwYOC88Snokklg5Gt11G8'),
  ('225100050', '$argon2id$v=19$m=65536,t=3,p=4$a8uzUpKrY+zktwuXkeHndA$HHfe8K8ya5h4uyz6Vt/RT25gZ5+AXIQIy+WTUMk5mRc'),
  ('225100051', '$argon2id$v=19$m=65536,t=3,p=4$OsmrA1LMvok+fY8euFbtsg$C0Ze4UdFVYBNwW76aJwizBDWXbeB30DFwKUkcQ7tu2c'),
  ('225100052', '$argon2id$v=19$m=65536,t=3,p=4$x99kvNpRM16y9ZIyMRaFcw$GT3EjejGUisNkTM/x16m/SaOaA5zZuMFcCFs3oNK7DE'),
  ('225100053', '$argon2id$v=19$m=65536,t=3,p=4$4kj3KnJ4PDLJTRIdusRpFA$cf65vx9taKs+LJzXAmKg96ErWuS9Q8BshaOrltHkBlY'),
  ('225100054', '$argon2id$v=19$m=65536,t=3,p=4$czVq1FiaQvo0CeRYGLq5sQ$91DQM9K1q9hN0GXJsu2RT2s3U2tDcPAAlV2nEp6eJOk'),
  ('225100055', '$argon2id$v=19$m=65536,t=3,p=4$6v5QKxpID79LkY4rao3hOg$zjbK5wpj4d280Uew6W9JwcavSo4MSZsaNdIruMSw9Qs'),
  ('225100056', '$argon2id$v=19$m=65536,t=3,p=4$qMwFKFLxmSnv2ilIAYBrXQ$CCIT8Np76mo5jbuPkX249f7iQH0EiB7rokNpK9+M9WA'),
  ('225100057', '$argon2id$v=19$m=65536,t=3,p=4$UvUdHFV106wSEXiOPQ2Iww$yjPfD5Gum8ednpaiewxTjmetfq0o2ROSJ46ECqPo8n0'),
  ('225100058', '$argon2id$v=19$m=65536,t=3,p=4$ZrxD0aaR7wY1bouRF+ppeA$BMLTkXnf/RkmmAKymR20xBKCicRMS38X0lhS/1QkRFk'),
  ('225100059', '$argon2id$v=19$m=65536,t=3,p=4$dKrX356gfOenJh1Rg9uEbA$FwDEzhT1SlkjZfl7/ZbauuppSgXp+7j0RSh1boTNWfk'),
  ('225100060', '$argon2id$v=19$m=65536,t=3,p=4$wrbLC7EXz5xdR6rm7oaHaQ$YbBAsqFWu7tuBScIDakB5MXqJwb8ygpS2Sa3xVZAnnM'),
  ('225100061', '$argon2id$v=19$m=65536,t=3,p=4$NVMnL/oIu2qA82enYcPrqQ$UY93rOBAADZ9jBYq7SwugQ14SVD2MWb+uBuKbvtyvcc'),
  ('225100062', '$argon2id$v=19$m=65536,t=3,p=4$oAf18kVIzBO36cctt60ltQ$GJrd1RxZQPk6ta89vD9jEEawvkdbK2b0J33J1SpkSHg'),
  ('226000123', '$argon2id$v=19$m=65536,t=3,p=4$EzzvS4ln5eTd0jrlZznRNw$ab0rsZJwwkDSgP00/RsEFB13xqXg20uAlBlqPuJzoNM'),
  ('226100001', '$argon2id$v=19$m=65536,t=3,p=4$z6uH7AQpyD/T7x2BX+aeHA$ym4eLkljQla4Mye8S/G/yLywkpeU/iJURWnhaoXE2UI'),
  ('226100002', '$argon2id$v=19$m=65536,t=3,p=4$pcQ4Ttw86AvHpr2ost8CVw$LM8AgurN5Dn7zXTfLYUZ+XQf4Gsx3rg7c/BTpO1qdpw'),
  ('226100003', '$argon2id$v=19$m=65536,t=3,p=4$/dMd4LLURg1N1kJVV0ZPng$261+EgXMhXKZ01vqkdkoCbXpaRv30Q9d+gPtKDYhnwY'),
  ('226100004', '$argon2id$v=19$m=65536,t=3,p=4$xPVI1aZNUIbe9QMMSxqIGQ$txeSp5Ccipy/z+pwLhAltOjzTIGq/daPpDBYjoS5ib0'),
  ('226100005', '$argon2id$v=19$m=65536,t=3,p=4$R81twkn+CH+eFQSUJx0NMQ$eMbGBBwr5Lyo4TZ6rLR9oFe8XD9Dh0ml/pdWHRRlj8g'),
  ('226100006', '$argon2id$v=19$m=65536,t=3,p=4$WeWuQj8laNvT8o4foW3KCg$TMxpNX7Yfa9gBZikWR+ptUaE64lR36NWkvKF/Yyme0c'),
  ('226100007', '$argon2id$v=19$m=65536,t=3,p=4$h1bfg9XHjiShsQ452AOBEA$3fv4CXQjZCspymAPCXB61XuozVACvxTK0EHScZdcocA'),
  ('226100008', '$argon2id$v=19$m=65536,t=3,p=4$F0tmCUwtkdMAbYmuneZS2w$/2eotdDEXhWylOY4fEApQyil2UXMhpizC5l6wA8bFA8'),
  ('226100009', '$argon2id$v=19$m=65536,t=3,p=4$//NTpozvvm8ovoJRUjpiXA$Kz76QCljvxkGjR98zdnXWMly5rr9KMZQqHPsRtQciiM'),
  ('226100010', '$argon2id$v=19$m=65536,t=3,p=4$gUSjsqZ/kgnPGCcl/RuLmA$TCVF0dlOOEqRIsxlE5XExzR30UHH4GuSlszOIsW6ZPs'),
  ('226100011', '$argon2id$v=19$m=65536,t=3,p=4$tPwyw3quuow8886pzkThvQ$TVWrZnxhFfUqHTERqYX7ztuJkGuxJaE2xGzcX/NX85w'),
  ('226100012', '$argon2id$v=19$m=65536,t=3,p=4$E7DsuJIV8Dmj6Z9g8+0Jxg$3J9AytlIEW0FaUixn3I+XgXUPymRzpUjI41Pb9tQLB8'),
  ('226100013', '$argon2id$v=19$m=65536,t=3,p=4$bI83/18hRmtvugc5XUdf+Q$Foijcl+jCG9BRzV9kOBUNkmSCG9m6O7lV0FIAJJxh28'),
  ('226100014', '$argon2id$v=19$m=65536,t=3,p=4$NPcOZ1yW5a3qi2/SFUnZ3A$S+uN9EWpNku+1l9IyDvoXuXDSdhx7KnkBXd/VSAklvs'),
  ('226100015', '$argon2id$v=19$m=65536,t=3,p=4$Neu05bSFM3PE+HUfaQ4vkA$HsBquXlChuFFYs/uZINAODY1+qNcEvEAwfw/TOW69L8'),
  ('226100016', '$argon2id$v=19$m=65536,t=3,p=4$MdPe/olWqqHnjctpZACN6A$CSP8QSMKjpsTtM7NgbIwSKSGVDisZLR24iDzFRezedA'),
  ('226100017', '$argon2id$v=19$m=65536,t=3,p=4$2DG+rDJJcTzq/dYENA2roA$B5m5WLXqXMnqJGmDHVHuCmWpnmrT2F8W/W1HDHWWk4E'),
  ('226100018', '$argon2id$v=19$m=65536,t=3,p=4$TsLO3Q2jPC7k4lckuSfDrg$2TS2ceFRAxfddmEFeXqxmgwl5TclVgjjpwfRy9tM/bg'),
  ('226100019', '$argon2id$v=19$m=65536,t=3,p=4$yAq6dYFI5334lWT1EWqjQQ$JVuOUUw3dgBuOy72Hu3U72NMP0h1OVjl2TfzM4gRVrI'),
  ('226100020', '$argon2id$v=19$m=65536,t=3,p=4$nW5eRrWYTxv4A3fmY10YVQ$rtZZF0m8NDVNqsk/TKXBEvRlIZ7PBYtlKYBKAcTiKjc'),
  ('226100021', '$argon2id$v=19$m=65536,t=3,p=4$DciMHAcbaZoK4zkf//D/SQ$fiHI1b6yWp9YWdKy85BMM+uA9ndFOkuCNSHlkLyTkNk'),
  ('226100022', '$argon2id$v=19$m=65536,t=3,p=4$PbSsww7KRWayd8VmwlP4Pw$Am9/PSZZb6VEPfimWxk5H6+sHtXY+NBQcK56siY7RaI'),
  ('226100023', '$argon2id$v=19$m=65536,t=3,p=4$2f7vZcQDyujPiI3bwDiQPw$R+eKYJ0jr8t5n1A7oOHRz4a8xgCqCkGQjtdVTPkatfA'),
  ('226100024', '$argon2id$v=19$m=65536,t=3,p=4$MMfNrlfNiTjnkSm8+W1bLA$3DRQo6ozGwKErOLRV5SR0vXi+gOHf0HlNSQ+9NudRi4'),
  ('226100025', '$argon2id$v=19$m=65536,t=3,p=4$LqlqTkWP1/EQnFA2Sjf/Vw$kkBCkSZkeSFgMxvXRI5AqmZHjhuLi/zKUx4Q+rIBOXs'),
  ('226100026', '$argon2id$v=19$m=65536,t=3,p=4$QRcLRh5yr9KWIHo/fnPkMQ$59WfVl6zQPT6mjuVKsRydzxgCMvY46QTX/88M5b/cX4'),
  ('226100027', '$argon2id$v=19$m=65536,t=3,p=4$kulWF1UXIE6rJr3cu8fusQ$dfCzGEgii0z7qjL2KJm9b1NlH8hiC6vI7G5Oqz3i8rY'),
  ('226100028', '$argon2id$v=19$m=65536,t=3,p=4$jv6dyT/pOew0VPxXHAWBUw$aXaftwbYTnohcrU4c1uqpzTIx4SfucPwr8VPFwJWrxE'),
  ('226100029', '$argon2id$v=19$m=65536,t=3,p=4$TKw/PV528ibFKRL+fYE95w$KELEKt1xubOk/w+imNcn5bhtbAgr5XejPwxFlHuGkPs'),
  ('226100030', '$argon2id$v=19$m=65536,t=3,p=4$lJLpyfdaK7pulA5TMlAFGA$M+cLLFeP7y4Ahqv7XT/6v//S9bcPD5C/HObJXx5hrtc'),
  ('226100031', '$argon2id$v=19$m=65536,t=3,p=4$+0OIkpCjXVz0xVT8I//qZA$0ISDM/hC/JA92W+PIYCmdugH/kAe4vwqou5kinaJ2zc'),
  ('226100032', '$argon2id$v=19$m=65536,t=3,p=4$1NAsjYj8QjRGOi6rVvEhRw$8/Ujm+PDpNi2DgzZsIztIwGGGegmkPVpO+96WXlCYck'),
  ('226100033', '$argon2id$v=19$m=65536,t=3,p=4$jl+jO1ijnfP9c0tT09VeqA$sKG8hxf6S6Zi/wgKQU/gwD6ZdYih2ZN9JmlUoZL5Nm8'),
  ('226100034', '$argon2id$v=19$m=65536,t=3,p=4$gyo1ksGOHUFMe3tlYI23+w$rRrPQjnH1qcGcXa510JEFUc14UDpYv+2qlvvuSKJpDQ'),
  ('310000001', '$argon2id$v=19$m=65536,t=3,p=4$KrIjZ5SQvtgLmR4zK3/CTw$eKOnjAUKVhWLW+MGn7MZDb7F9LT8Zegg8rjo3bQo79I'),
  ('310000002', '$argon2id$v=19$m=65536,t=3,p=4$/lHzAj3VgatvueCkETGAng$K6WuHsDrHRVJqDCUuAr8Pbb/0ukKsEEzK9uV2RMx79s'),
  ('310000003', '$argon2id$v=19$m=65536,t=3,p=4$ajPpKgpk0Qz8RzldkPAnzg$5gfP4aVo2bquENY6J1LmeyAm6Za/RV2FNtoTnDLWJQc'),
  ('310000004', '$argon2id$v=19$m=65536,t=3,p=4$O1EORo0S/ibw2IU+9Br0Zw$iCL3zWn0EnVLg2w8EuV+E4DfS4XGDYj8+Vo6yQsXoec'),
  ('310000005', '$argon2id$v=19$m=65536,t=3,p=4$DFHkXYMlNcXE4I+rwFrdUA$rntIyY6uJNwT7lB1OZOr1DTQS7hb3be4s6chhSo2Zoc'),
  ('310000006', '$argon2id$v=19$m=65536,t=3,p=4$EW+LUZQO7kUgSclHVwGXPQ$dZWITEac0WmpHWHKoiF1fTO7T0TfUs3GYN2rJ/NicnU'),
  ('310000007', '$argon2id$v=19$m=65536,t=3,p=4$eotKcxcpYCEc2rLdRJC6Qw$znQbKL0BtZgrJ2fdjHsATVhjHjHmh7tyMOKEDD7BvTU'),
  ('310000008', '$argon2id$v=19$m=65536,t=3,p=4$Sx/UairQ3H8OJYb12LUV+A$CL8zXqqpQZfWIP09X/jJZ4SNJjXbnpe10QJXVKsGMpI'),
  ('310000009', '$argon2id$v=19$m=65536,t=3,p=4$dsumPMMRK8dj9U7M8DocjQ$bxkx019yn6EjlXuV2HcYS1zZQbSj8lsjsdZS8dG79Zw'),
  ('310000010', '$argon2id$v=19$m=65536,t=3,p=4$ZQetHEczOU2KoOOQxOPrzA$tUqAFrewi2lOOMJHX0gAk+8i4ueii1g6e9spt76tkkk'),
  ('310000011', '$argon2id$v=19$m=65536,t=3,p=4$uTzVmsdDv1yCEX/zuuo7bg$AikzL+LNQ9abUcR41UoMg4RrBDgC8gE2SZELDJfYmDM'),
  ('310000012', '$argon2id$v=19$m=65536,t=3,p=4$cBd5Jfkt6L3iiFwoabtrFA$YEmb64wgGOTfgdhxV90tNRPnGXZ6x3rogm8rRmjFsa4'),
  ('310000013', '$argon2id$v=19$m=65536,t=3,p=4$xAQzXkGtD8940r1I8xD1Cg$13bKlsTofQ2fEKjss6wszUylL37vgAH0QLOjxzeZ0UM'),
  ('310000014', '$argon2id$v=19$m=65536,t=3,p=4$M6bPkRghhseQ4AODcYLjDQ$UcpRXJYjHqZsfoPxWqqFNOl9taCiKG8NF5zzzgr3oXA'),
  ('310000015', '$argon2id$v=19$m=65536,t=3,p=4$ZyrDh7UvDVkQH+5Wto5VuA$RLpERyIWT9OagRarQFbej7PCneo/T2cKMHTeqARjFnQ'),
  ('310000016', '$argon2id$v=19$m=65536,t=3,p=4$Jlh1gRl42vLEDxrmDdwNmA$07W+ySPBSTXHudDtmJaxjVluOosIBGkZU6P8UFpiVQk'),
  ('310000017', '$argon2id$v=19$m=65536,t=3,p=4$UxkmzK487RxMTFNMhMCx7A$xqAsQp/xAUlbFAU0SJeTpcmuYPI9mDGwEO9QQUK3z2Y'),
  ('310000018', '$argon2id$v=19$m=65536,t=3,p=4$md8i2ShFrnlWEtTY7LTXCg$KVp1X5VXM10YvXwLPl6HIavery13MC4btfaqSa2aN34'),
  ('310000019', '$argon2id$v=19$m=65536,t=3,p=4$nhYbaUapI9xsatmtv80O1g$5sDjtd5qRQgjb8jRCnOyBi692ym0/lwejLIxHR9NooI'),
  ('310000020', '$argon2id$v=19$m=65536,t=3,p=4$hZETnnScWlZk7mpYNzRdAg$vb9D7yA1+cZKbVf7LohiOc74xi7hnU4EAkyKdxnRLNM'),
  ('310000021', '$argon2id$v=19$m=65536,t=3,p=4$0BQ4/gyMFUyY56NeF9fVtw$vj7W2HOt2eSSqw+4btbD6jYSujBMftDqK5+lOsyKeCM'),
  ('310000022', '$argon2id$v=19$m=65536,t=3,p=4$nNDHzNK0lkEYQoGVDoQEwQ$Bx4s8jqtrBkiTlCNgmLQvdZbwco8y5+phjp7L/8+n+s'),
  ('310000023', '$argon2id$v=19$m=65536,t=3,p=4$a+9hs9arw+hAs9u9R34rVA$mhlJE05dfH/a+S2i6NFLc1DA7uhgQvsN2h9O9F40IZ0'),
  ('310000024', '$argon2id$v=19$m=65536,t=3,p=4$d37iYPUfjdr+pKqfhrBueg$rwiTK6Hj4+5C3InMZL8cM5XDDNOtbegZwsio6LzlstA'),
  ('310000025', '$argon2id$v=19$m=65536,t=3,p=4$CkLDbmHIitmUZiOvpBnGgg$3GPqTf206aSbJqWfXO89OrhDpAmsQp0UL37OFPfB6JA'),
  ('310000026', '$argon2id$v=19$m=65536,t=3,p=4$2uNWltdl7HSIPv3ITCMl0g$NeQxnCuRTUrcUREL4oCEfqakl0UlG9o80Vv9EbVyMWQ'),
  ('310000027', '$argon2id$v=19$m=65536,t=3,p=4$zAba85mCXEITbT7nC5eJ1Q$i7uR1NOgd60xZ0DH4BGzG+Ba/Gnm1m8Cmbkdvl42OTY'),
  ('310000028', '$argon2id$v=19$m=65536,t=3,p=4$I0xjqGJhYFW3z8elq9biJg$s8NrW1Ddvuej1AsHtGlBU7CFWZSGhe9rPabNHqFZh3U'),
  ('310000029', '$argon2id$v=19$m=65536,t=3,p=4$1hWSeezCoJ9MmOnsujL55w$vhhCjY2UGjAm8lK7DU5+N2Ud+TS5ZE19KOjyORPmbH4'),
  ('310000030', '$argon2id$v=19$m=65536,t=3,p=4$ibDOwCLF6rECAvChyj4avA$84gxeLXiUb9nUK+yAJkaRb1igarjOFGFw8TS4QB2ADw'),
  ('320000001', '$argon2id$v=19$m=65536,t=3,p=4$k7Jp30o0XSKViuz0bo6mvQ$MLuWx2NF9ivWrwKTtKk/Kp+zketE2fA5EAHWWytA5mg'),
  ('320000002', '$argon2id$v=19$m=65536,t=3,p=4$Q+gJTn9Chq/mj/I659pmeg$TGYFdj+UY846sInDphxE65kTMFvo7TOcAYAZnkZWskU'),
  ('320000003', '$argon2id$v=19$m=65536,t=3,p=4$nOLUJt9PMRMEPzJKYCgD3g$BbaB2yHb8ZGpO6/8bZU3H01S0hlT7iV4OP1ln1oasm8'),
  ('320000004', '$argon2id$v=19$m=65536,t=3,p=4$c7i4DXPoikNyb79kHxBGEg$WtzsvoFyK+k3hauCSgoEeUPjUQVTY0OH3TT++ryG4Vk'),
  ('320000005', '$argon2id$v=19$m=65536,t=3,p=4$3yULpT9X2iM0htYl1/xhlA$tAt5pb+TgVwWHp5QsTeBwIa2FeY+M3FaD/FocnBbMRs'),
  ('320000006', '$argon2id$v=19$m=65536,t=3,p=4$6QERk9qd5oFHyqGpEEN00w$2TT1lDEDexcU9LIue0OmM8wEIwZ+KYvVQMRI/KoKwNE'),
  ('320000007', '$argon2id$v=19$m=65536,t=3,p=4$45Xzh2nsqtzb0v/ILFpqbQ$c7FQbmii75MPd8bi8q9dZRDc8Mp4+cySIcW2xoXFtxQ'),
  ('320000008', '$argon2id$v=19$m=65536,t=3,p=4$y/tNHbkmcaxEK3s65JyGlg$4hbQSaQcnWRBUC+oc4h270UZfa1SwdZyh0ErQr3PUgM'),
  ('320000009', '$argon2id$v=19$m=65536,t=3,p=4$UwQLZ7OOV2M+YbezPWHbHA$5rZnlEI1oLlCbbM30jloAEI9Tqp/i90Au8EOixIz11c'),
  ('320000010', '$argon2id$v=19$m=65536,t=3,p=4$nd2P/oq8hC5b7fxSENvIFw$rWrBUSeVq/vDNBiCKPXbwCqRE9mucjLyGRSiuSCSLGA')
  ) AS v(code, hash)
 WHERE u.code = v.code;

-- Resumen de lo cargado.
SELECT (SELECT count(*) FROM sv_student) AS alumnos, (SELECT count(*) FROM sv_prof) AS profesores,
       (SELECT count(*) FROM sv_admin) AS administrativos, (SELECT count(*) FROM sv_group) AS grupos,
       (SELECT count(*) FROM acad.enrollments WHERE student_code IN (SELECT code FROM sv_student)) AS inscripciones,
       (SELECT count(*) FROM acad.kardex_entries WHERE student_code IN (SELECT code FROM sv_student)) AS kardex,
       (SELECT count(*) FROM lms.submissions WHERE student_code IN (SELECT code FROM sv_student)) AS entregas;

COMMIT;

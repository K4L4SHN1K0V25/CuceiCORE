"""
Modelos ORM de CuceiCORE, uno por esquema de PostgreSQL.

Importar este paquete registra TODAS las tablas en `Base.metadata`; por eso
`migrations/env.py` lo importa antes de autogenerar migraciones.
"""
from app.models import acad, adm, core, lms  # noqa: F401  (registro de tablas)
from app.models.acad import (
    Calendar,
    Career,
    ClassGroup,
    ClassSession,
    Course,
    CoursePrerequisite,
    CurriculumItem,
    Enrollment,
    GroupProposal,
    KardexEntry,
    RegistrationTurn,
    RegistrationWindow,
    StudentProfile,
    WindowRelease,
)
from app.models.adm import (
    Case,
    CaseEvent,
    CaseTopic,
    Request,
    RequestCredentialDetails,
    RequestDocumentDetails,
    RequestEnrollmentDetails,
    RequestInquiryDetails,
    RequestEvent,
    RequestType,
)
from app.models.core import Area, AuthSession, FolioCounter, GradeAudit, LoginAttempt, Notification, User, UserRole
from app.models.lms import Announcement, File, Submission, SubmissionFile, Task, TaskAttachment

__all__ = [
    "Announcement",
    "Area",
    "AuthSession",
    "Calendar",
    "Career",
    "Case",
    "CaseEvent",
    "CaseTopic",
    "ClassGroup",
    "ClassSession",
    "Course",
    "CoursePrerequisite",
    "CurriculumItem",
    "Enrollment",
    "File",
    "FolioCounter",
    "GradeAudit",
    "GroupProposal",
    "KardexEntry",
    "LoginAttempt",
    "Notification",
    "RegistrationTurn",
    "RegistrationWindow",
    "Request",
    "RequestCredentialDetails",
    "RequestDocumentDetails",
    "RequestEnrollmentDetails",
    "RequestInquiryDetails",
    "RequestEvent",
    "RequestType",
    "StudentProfile",
    "Submission",
    "SubmissionFile",
    "Task",
    "TaskAttachment",
    "User",
    "UserRole",
    "WindowRelease",
]

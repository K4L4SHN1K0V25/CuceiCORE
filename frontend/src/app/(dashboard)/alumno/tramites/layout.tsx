/**
 * Layout de la sección Trámites ("/alumno/tramites/*"): pone el título grande
 * y las píldoras de navegación sobre cada página de la sección. El contador
 * de "Mis solicitudes" son las solicitudes enviadas o en revisión.
 */
import { TramitesHeader } from "@/components/student/tramites-header";
import { getStudentRequests } from "@/services/student";

export default async function TramitesLayout({ children }: { children: React.ReactNode }) {
  const requests = await getStudentRequests();
  const openCount = requests.filter((r) => r.status === "enviada" || r.status === "en-revision").length;
  return (
    <>
      <TramitesHeader openCount={openCount} />
      {children}
    </>
  );
}

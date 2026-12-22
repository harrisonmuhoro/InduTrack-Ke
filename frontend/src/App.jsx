import { Routes, Route, Navigate } from 'react-router-dom';
import StudentLayout from './pages/student/StudentLayout';
import StudentOverview from './pages/student/StudentOverview';
import StudentApplications from './pages/student/StudentApplications';
import StudentLogbook from './pages/student/StudentLogbook';
import StudentDocuments from './pages/student/StudentDocuments';
import StudentSmartMatch from './pages/student/StudentSmartMatch';
import CompanyEvaluation from './pages/student/CompanyEvaluation';
import StudentEvaluationResults from './pages/student/StudentEvaluationResults';
import CompanyLayout from './pages/company/CompanyLayout';
import CompanyOverview from './pages/company/CompanyOverview';
import CompanyEvaluationForm from './pages/company/CompanyEvaluationForm';
import CompanyManagerLayout from './pages/company-manager/CompanyManagerLayout';
import CompanyManagerDashboard from './pages/company-manager/CompanyManagerDashboard';
import CompanyManagerProfile from './pages/company-manager/CompanyManagerProfile';
import CompanyManagerOpportunities from './pages/company-manager/CompanyManagerOpportunities';
import CompanyManagerApplicants from './pages/company-manager/CompanyManagerApplicants';
import CompanyManagerPlacements from './pages/company-manager/CompanyManagerPlacements';
import CompanyManagerSupervisors from './pages/company-manager/CompanyManagerSupervisors';
import CompanyManagerAssignments from './pages/company-manager/CompanyManagerAssignments';
import CompanyManagerReports from './pages/company-manager/CompanyManagerReports';
import RoleRouteGuard from './components/RoleRouteGuard';
import SupervisorLayout from './pages/supervisor/SupervisorLayout';
import SupervisorOverview from './pages/supervisor/SupervisorOverview';
import SupervisorFieldVisits from './pages/supervisor/SupervisorFieldVisits';
import InstitutionLayout from './pages/institution/InstitutionLayout';
import InstitutionOverview from './pages/institution/InstitutionOverview';
import InstitutionStudents from './pages/institution/InstitutionStudents';
import InstitutionPartners from './pages/institution/InstitutionPartners';
import InstitutionLogbooks from './pages/institution/InstitutionLogbooks';
import InstitutionPlacements from './pages/institution/InstitutionPlacements';
import InstitutionReports from './pages/institution/InstitutionReports';
import SuperAdminLayout from './pages/superadmin/SuperAdminLayout';
import OverviewPage from './pages/superadmin/OverviewPage';
import InstitutionsPage from './pages/superadmin/InstitutionsPage';
import UsersPage from './pages/superadmin/UsersPage';
import AuditLogsPage from './pages/superadmin/AuditLogsPage';
import SystemHealthPage from './pages/superadmin/SystemHealthPage';
import MessagesPage from './pages/MessagesPage';
import ProfilePage from './pages/ProfilePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import SupervisorInvitationAcceptance from './pages/SupervisorInvitationAcceptance';

function App() {
  return (
    <Routes>
      <Route path="/" element={<LoginPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/supervisor/accept-invitation" element={<SupervisorInvitationAcceptance />} />
      <Route path="/student" element={<RoleRouteGuard allowedRoles={['student', 'super_admin']}><StudentLayout /></RoleRouteGuard>}>
        <Route index element={<StudentOverview />} />
        <Route path="logbook" element={<StudentLogbook />} />
        <Route path="applications" element={<StudentApplications />} />
        <Route path="documents" element={<StudentDocuments />} />
        <Route path="match" element={<StudentSmartMatch />} />
        <Route path="evaluation" element={<CompanyEvaluation />} />
        <Route path="results" element={<StudentEvaluationResults />} />
      </Route>
      <Route path="/company" element={<RoleRouteGuard allowedRoles={['company_supervisor', 'super_admin']}><CompanyLayout /></RoleRouteGuard>}>
        <Route index element={<CompanyOverview />} />
        <Route path="applicants" element={<Navigate to="/company" replace />} />
        <Route path="evaluate" element={<CompanyEvaluationForm />} />
      </Route>
      <Route
        path="/company-manager"
        element={
          <RoleRouteGuard allowedRoles={['company']}>
            <CompanyManagerLayout />
          </RoleRouteGuard>
        }
      >
        <Route index element={<CompanyManagerDashboard />} />
        <Route path="opportunities" element={<CompanyManagerOpportunities />} />
        <Route path="applicants" element={<CompanyManagerApplicants />} />
        <Route path="placements" element={<CompanyManagerPlacements />} />
        <Route path="supervisors" element={<CompanyManagerSupervisors />} />
        <Route path="assignments" element={<CompanyManagerAssignments />} />
        <Route path="reports" element={<CompanyManagerReports />} />
        <Route path="profile" element={<CompanyManagerProfile />} />
      </Route>
      <Route
        path="/supervisor"
        element={
          <RoleRouteGuard allowedRoles={['academic_supervisor', 'institution_supervisor', 'company_supervisor', 'super_admin']}>
            <SupervisorLayout />
          </RoleRouteGuard>
        }
      >
        <Route index element={<SupervisorOverview />} />
        <Route path="visits" element={<SupervisorFieldVisits />} />
      </Route>
      <Route path="/institution" element={<RoleRouteGuard allowedRoles={['institution_admin', 'super_admin']}><InstitutionLayout /></RoleRouteGuard>}>
        <Route index element={<InstitutionOverview />} />
        <Route path="students" element={<InstitutionStudents />} />
        <Route path="partners" element={<InstitutionPartners />} />
        <Route path="logbooks" element={<InstitutionLogbooks />} />
        <Route path="placements" element={<InstitutionPlacements />} />
        <Route path="reports" element={<InstitutionReports />} />
      </Route>
      <Route path="/superadmin" element={<RoleRouteGuard allowedRoles={['super_admin']}><SuperAdminLayout /></RoleRouteGuard>}>
        <Route index element={<OverviewPage />} />
        <Route path="institutions" element={<InstitutionsPage />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="audit-logs" element={<AuditLogsPage />} />
        <Route path="system" element={<SystemHealthPage />} />
      </Route>
      <Route path="/messages" element={<MessagesPage />} />
      <Route path="/profile" element={<ProfilePage />} />
    </Routes>
  );
}

export default App;

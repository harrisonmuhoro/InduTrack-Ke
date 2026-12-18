import api from '../axios';

export const companyManagerApi = {
  // Foundation (CM-1C-A)
  getDashboard: () => api.get('/company-manager/dashboard').then((res) => res.data),
  getCompanyProfile: () => api.get('/company-manager/company').then((res) => res.data),
  updateCompanyProfile: (payload) => api.put('/company-manager/company', payload).then((res) => res.data),

  // B1: Attachment Opportunities (Slots)
  getSlots: (params = {}) => api.get('/company-manager/slots', { params }).then((res) => res.data),
  getSlot: (slotId) => api.get(`/company-manager/slots/${slotId}`).then((res) => res.data),
  // Laravel returns the create response as a JsonResource response ({ data: {...} }),
  // while update/close return the resource object directly. Keep that transport
  // difference inside the service so pages always receive an opportunity object.
  createSlot: (payload) =>
    api.post('/company-manager/slots', payload).then((res) => res.data?.data ?? res.data),
  updateSlot: (slotId, payload) => api.put(`/company-manager/slots/${slotId}`, payload).then((res) => res.data),
  closeSlot: (slotId) => api.patch(`/company-manager/slots/${slotId}/close`).then((res) => res.data),
  getSlotApplicants: (slotId, params = {}) =>
    api.get(`/company-manager/slots/${slotId}/applicants`, { params }).then((res) => res.data),

  // B2: Applicants & Application Decisions
  getApplicants: (params = {}) => api.get('/company-manager/applicants', { params }).then((res) => res.data),
  getApplicant: (applicationId) =>
    api.get(`/company-manager/applicants/${applicationId}`).then((res) => res.data),
  updateApplicantStatus: (applicationId, status) =>
    api.patch(`/company-manager/applicants/${applicationId}/status`, { status }).then((res) => res.data),

  // B3: Placements
  getPlacements: (params = {}) => api.get('/company-manager/placements', { params }).then((res) => res.data),
  getPlacement: (placementId) =>
    api.get(`/company-manager/placements/${placementId}`).then((res) => res.data),

  // B4: Supervisors
  getSupervisors: (params = {}) => api.get('/company-manager/supervisors', { params }).then((res) => res.data),
  getSupervisor: (supervisorId) =>
    api.get(`/company-manager/supervisors/${supervisorId}`).then((res) => res.data),
  inviteSupervisor: (payload) =>
    api.post('/company-manager/supervisors/invitations', payload).then((res) => res.data),
  getSupervisorInvitations: (params = {}) =>
    api.get('/company-manager/supervisor-invitations', { params }).then((res) => res.data),
  revokeSupervisorInvitation: (invitationId) =>
    api.patch(`/company-manager/supervisor-invitations/${invitationId}/revoke`).then((res) => res.data),
  resendSupervisorInvitation: (invitationId) =>
    api.patch(`/company-manager/supervisor-invitations/${invitationId}/resend`).then((res) => res.data),
  activateSupervisor: (supervisorId, reason = null) =>
    api
      .patch(`/company-manager/supervisors/${supervisorId}/activate`, reason ? { reason } : {})
      .then((res) => res.data),
  deactivateSupervisor: (supervisorId, reason = null) =>
    api
      .patch(`/company-manager/supervisors/${supervisorId}/deactivate`, reason ? { reason } : {})
      .then((res) => res.data),

  // B5: Placement-Supervisor Assignments
  assignPlacementSupervisor: (placementId, payload) =>
    api.put(`/company-manager/placements/${placementId}/supervisor`, payload).then((res) => res.data),
  unassignPlacementSupervisor: (placementId, reason = null) =>
    api
      .delete(`/company-manager/placements/${placementId}/supervisor`, {
        data: reason ? { reason } : {},
      })
      .then((res) => res.data),

  // B6: Reports
  getReports: (params = {}) => api.get('/company-manager/reports', { params }).then((res) => res.data),
};

export default companyManagerApi;

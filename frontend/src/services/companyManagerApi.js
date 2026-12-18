import api from '../axios';

export const companyManagerApi = {
  // Foundation (CM-1C-A)
  getDashboard: () => api.get('/company-manager/dashboard').then((res) => res.data),
  getCompanyProfile: () => api.get('/company-manager/company').then((res) => res.data),
  updateCompanyProfile: (payload) => api.put('/company-manager/company', payload).then((res) => res.data),

  // B1: Attachment Opportunities (Slots)
  getSlots: (params = {}) => api.get('/company-manager/slots', { params }).then((res) => res.data),
  getSlot: (slotId) => api.get(`/company-manager/slots/${slotId}`).then((res) => res.data),
  createSlot: (payload) => api.post('/company-manager/slots', payload).then((res) => res.data),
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
};

export default companyManagerApi;

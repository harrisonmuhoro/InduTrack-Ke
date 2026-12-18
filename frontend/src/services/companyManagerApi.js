import api from '../axios';

export const companyManagerApi = {
  getDashboard: () => api.get('/company-manager/dashboard').then((res) => res.data),
  getCompanyProfile: () => api.get('/company-manager/company').then((res) => res.data),
  updateCompanyProfile: (payload) => api.put('/company-manager/company', payload).then((res) => res.data),
};

export default companyManagerApi;

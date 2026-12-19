import React, { useEffect, useState } from 'react';
import api from '../../axios';

const API_BASE = 'http://localhost:8000/api';

function exportUrl(path) {
    return `${API_BASE}${path}?format=csv`;
}

export default function InstitutionReports() {
    const [evaluations, setEvaluations] = useState({ rows: [], summary: {} });
    const [compliance, setCompliance] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        Promise.all([
            api.get('/admin/reports/evaluations'),
            api.get('/admin/reports/compliance'),
        ])
            .then(([evaluationResponse, complianceResponse]) => {
                setEvaluations(evaluationResponse.data || { rows: [], summary: {} });
                setCompliance(complianceResponse.data || {});
            })
            .catch((err) => setError(err.response?.data?.message || 'Unable to load institution reports.'))
            .finally(() => setLoading(false));
    }, []);

    if (loading) return <p className="text-sm text-on-surface-variant">Loading institution reports...</p>;
    if (error) {
        return <div className="rounded-xl border border-error/30 bg-error-container/20 p-6 text-error">{error}</div>;
    }

    const summary = evaluations.summary || {};
    const cards = [
        ['Placements', summary.total_placements || 0],
        ['Company evaluations', summary.company_evaluations || 0],
        ['Academic evaluations', summary.academic_evaluations || 0],
        ['Completed weighted scores', summary.completed_scores || 0],
        ['Average final score', summary.average_final_score == null ? '—' : `${Number(summary.average_final_score).toFixed(2)}%`],
    ];

    return (
        <div className="space-y-8 animate-in fade-in duration-300">
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
                <div>
                    <h1 className="text-headline-md font-headline-md">Reports &amp; Exports</h1>
                    <p className="text-body-sm text-on-surface-variant mt-2">
                        Institution-scoped placement, compliance, and evaluation reporting. Final scores use 50% company and 50% academic weighting.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <a className="px-4 py-2 rounded-lg bg-primary text-white text-sm font-bold" href={exportUrl('/admin/reports/placements')}>Export placements CSV</a>
                    <a className="px-4 py-2 rounded-lg bg-secondary-container text-on-secondary-container text-sm font-bold" href={exportUrl('/admin/reports/compliance')}>Export compliance CSV</a>
                    <a className="px-4 py-2 rounded-lg bg-[#F59E0B] text-[#064D37] text-sm font-bold" href={exportUrl('/admin/reports/evaluations')}>Export evaluations CSV</a>
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                {cards.map(([label, value]) => (
                    <div key={label} className="bg-white rounded-xl border border-border shadow-sm p-5">
                        <p className="text-label-caps text-on-surface-variant">{label}</p>
                        <p className="text-headline-sm font-headline-sm mt-2">{value}</p>
                    </div>
                ))}
            </div>

            <div className="bg-white rounded-xl border border-border shadow-sm overflow-hidden">
                <div className="p-5 border-b border-border">
                    <h2 className="text-headline-sm font-headline-sm">Evaluation &amp; Weighted Grade Report</h2>
                    <p className="text-sm text-on-surface-variant mt-1">Company rubric scores are normalized to 100 and combined equally with the academic score.</p>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-surface-container-low text-label-caps text-on-surface-variant">
                            <tr><th className="p-4">Student</th><th className="p-4">Company</th><th className="p-4">Status</th><th className="p-4">Company</th><th className="p-4">Academic</th><th className="p-4">Final</th></tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {(evaluations.rows || []).map((row) => (
                                <tr key={row.placement_id}>
                                    <td className="p-4 font-semibold">{row.student || '—'}<div className="text-xs text-on-surface-variant">{row.registration_number || '—'}</div></td>
                                    <td className="p-4">{row.company || '—'}</td>
                                    <td className="p-4 capitalize">{row.status || '—'}</td>
                                    <td className="p-4">{row.company_score == null ? 'Pending' : `${row.company_score}%`}</td>
                                    <td className="p-4">{row.academic_score == null ? 'Pending' : `${row.academic_score}%`}</td>
                                    <td className="p-4 font-bold">{row.final_score == null ? 'Pending' : `${row.final_score}%`}</td>
                                </tr>
                            ))}
                            {evaluations.rows?.length === 0 && <tr><td className="p-6 text-center text-on-surface-variant" colSpan="6">No placement evaluation records found.</td></tr>}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className="bg-white rounded-xl border border-border shadow-sm p-6">
                <h2 className="text-headline-sm font-headline-sm mb-4">Compliance Summary</h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                    <div><span className="text-on-surface-variant">Active placements</span><p className="font-bold text-lg">{compliance?.total_active_placements ?? 0}</p></div>
                    <div><span className="text-on-surface-variant">Logbooks this week</span><p className="font-bold text-lg">{compliance?.submitted_logbooks_this_week ?? 0}</p></div>
                    <div><span className="text-on-surface-variant">Inactive students</span><p className="font-bold text-lg">{compliance?.inactive_students_count ?? 0}</p></div>
                    <div><span className="text-on-surface-variant">Unresolved flags</span><p className="font-bold text-lg">{compliance?.unresolved_flags ?? 0}</p></div>
                </div>
            </div>
        </div>
    );
}

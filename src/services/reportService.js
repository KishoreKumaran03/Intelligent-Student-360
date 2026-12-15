export function buildDepartmentReport(data) { return { title: 'Department Intelligence Summary', generatedAt: data.generatedAt, scope: `${data.scope.department} · ${data.scope.programme} · Semester ${data.scope.semester}`, metrics: [{ label: 'Students', value: data.metrics.studentCount, source: data.sources[0], calculation: 'Count of students in the selected scope' }, { label: 'Average attendance', value: data.metrics.attendanceMean == null ? null : `${data.metrics.attendanceMean.toFixed(1)}%`, source: data.sources[1], calculation: 'Mean of present attendance values; missing values excluded' }, { label: 'Average CGPA', value: data.metrics.cgpaMean == null ? null : data.metrics.cgpaMean.toFixed(2), source: data.sources[2], calculation: 'Mean of present CGPA values; missing values excluded' }, { label: 'Students requiring attention', value: data.metrics.attentionCount, source: data.sources[1], calculation: 'Rule: attendance < 75% or active arrears > 0' }, { label: 'Open department issues', value: data.metrics.activeCases, source: data.sources[3], calculation: 'Count of non-closed department support issues' }, { label: 'Placement rate', value: `${data.metrics.placementRate}%`, source: 'placement-register.demo.v1', calculation: 'Placed students / eligible graduating students' }], notes: data.limitations }; }
function saveBlob(blob, fileName) { const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = fileName; a.click(); setTimeout(() => URL.revokeObjectURL(url), 500); }
function quoteCsv(value) { return `"${String(value ?? '').replaceAll('"', '""')}"`; }
export function exportReportCsv(report) { const rows = [['Report', report.title], ['Scope', report.scope], ['Generated', report.generatedAt], [], ['Metric', 'Value', 'Source', 'Calculation'], ...report.metrics.map(m => [m.label, m.value ?? 'Missing', m.source, m.calculation]), [], ['Limitations'], ...report.notes.map(n => [n])]; saveBlob(new Blob([rows.map(row => row.map(quoteCsv).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), 'student-360-department-report.csv'); }
export function exportAchievementReportCsv(items, filters = {}) {
    const rows = [['Report', 'Achievement and Research Register'], ['Generated', new Date().toISOString()], ['Filters', Object.entries(filters).filter(([, value]) => value && value !== 'All').map(([key, value]) => `${key}: ${value}`).join(' | ') || 'All records'], ['Records exported', items.length], [], ['Student ID', 'Student', 'Achievement group', 'Recorded category', 'Title', 'Organization', 'Date', 'Recognition', 'Verification', 'Source'], ...items.map(item => [item.studentId, item.studentName || '', item.categoryGroup || item.category, item.category, item.title, item.organization, item.date, item.recognition, item.verified ? 'Verified' : 'Needs review', item.source])];
    saveBlob(new Blob([rows.map(row => row.map(quoteCsv).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), 'student-360-filtered-achievements.csv');
}
export async function exportAchievementReportPdf(items, filters = {}) {
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF({ orientation: 'landscape' });
    let y = 16;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('Achievement and Research Register', 14, y);
    y += 7;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`Generated: ${new Date().toISOString()}`, 14, y);
    y += 5;
    doc.text(`Filters: ${Object.entries(filters).filter(([, value]) => value && value !== 'All').map(([key, value]) => `${key}: ${value}`).join(' | ') || 'All records'}`, 14, y);
    y += 9;
    doc.setFont('helvetica', 'bold');
    doc.text('Student', 14, y);
    doc.text('Category', 57, y);
    doc.text('Title', 103, y);
    doc.text('Date', 207, y);
    doc.text('Status', 238, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    for (const item of items) {
        const title = doc.splitTextToSize(`${item.title} · ${item.organization}`, 98);
        doc.text(String(item.studentName || item.studentId), 14, y);
        doc.text(String(item.category), 57, y);
        doc.text(title, 103, y);
        doc.text(String(item.date), 207, y);
        doc.text(item.verified ? 'Verified' : 'Needs review', 238, y);
        y += Math.max(5, title.length * 4) + 2;
        if (y > 190) {
            doc.addPage();
            y = 16;
        }
    }
    doc.setFontSize(8);
    doc.text('Department-controlled local demo report. Export contains only the filtered records shown in the register.', 14, 202);
    doc.save('student-360-filtered-achievements.pdf');
}
export function exportAIQueryReportCsv(answer) {
    const rows = [['Report', `AI query result · ${answer.title}`], ['Generated', new Date().toISOString()], ['Summary', answer.summary], ['Recommended action', answer.action], [], answer.rows?.length ? ['Student ID', 'Student', 'Section', 'Attendance', 'CGPA', 'Status', 'Arrears'] : ['Recorded gap', 'Count'], ...(answer.rows?.length ? answer.rows.map(student => [student.id, student.name, student.section, `${student.attendance}%`, student.cgpa, student.status, student.arrears]) : (answer.gaps || []).map(([gap, count]) => [gap, count]))];
    saveBlob(new Blob([rows.map(row => row.map(quoteCsv).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }), 'student-360-ai-query-report.csv');
}
export async function exportAIQueryReportPdf(answer) {
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF();
    let y = 18;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(`AI query report: ${answer.title}`, 16, y);
    y += 8;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    for (const text of [`Generated: ${new Date().toISOString()}`, `Summary: ${answer.summary}`, `Recommended action: ${answer.action}`]) {
        const lines = doc.splitTextToSize(text, 178);
        doc.text(lines, 16, y);
        y += lines.length * 5 + 2;
    }
    y += 4;
    doc.setFont('helvetica', 'bold');
    if (answer.rows?.length) {
        doc.text('Student', 16, y);
        doc.text('Section', 85, y);
        doc.text('Attendance', 125, y);
        doc.text('CGPA', 165, y);
        y += 6;
        doc.setFont('helvetica', 'normal');
        for (const student of answer.rows) {
            doc.text(`${student.name} (${student.id})`, 16, y);
            doc.text(String(student.section), 85, y);
            doc.text(`${student.attendance}%`, 125, y);
            doc.text(String(student.cgpa), 165, y);
            y += 6;
            if (y > 270) { doc.addPage(); y = 18; }
        }
    } else {
        doc.text('Recorded competency gap', 16, y);
        doc.text('Count', 140, y);
        y += 6;
        doc.setFont('helvetica', 'normal');
        (answer.gaps || []).forEach(([gap, count]) => { doc.text(String(gap), 16, y); doc.text(String(count), 140, y); y += 6; });
    }
    doc.setFontSize(8);
    doc.text('Synthetic local AI analytics result. This export is not an institutional record or prediction.', 16, 285);
    doc.save('student-360-ai-query-report.pdf');
}
export async function exportReportPdf(report) { const { jsPDF } = await import('jspdf'); const doc = new jsPDF(); let y = 18; doc.setFont('helvetica', 'bold'); doc.setFontSize(17); doc.text(report.title, 16, y); y += 8; doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text(`Scope: ${report.scope}`, 16, y); y += 5; doc.text(`Generated: ${report.generatedAt}`, 16, y); y += 9; for (const metric of report.metrics) {
    doc.setFont('helvetica', 'bold');
    doc.text(`${metric.label}: ${metric.value ?? 'Missing'}`, 16, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    const lines = doc.splitTextToSize(`Source: ${metric.source} · Calculation: ${metric.calculation}`, 175);
    doc.text(lines, 18, y);
    y += 5 * lines.length + 4;
    if (y > 270) {
        doc.addPage();
        y = 18;
    }
} doc.setFont('helvetica', 'bold'); doc.text('Limitations', 16, y); y += 6; doc.setFont('helvetica', 'normal'); for (const note of report.notes) {
    const lines = doc.splitTextToSize(`• ${note}`, 175);
    doc.text(lines, 18, y);
    y += 5 * lines.length + 2;
} doc.save('student-360-department-report.pdf'); }
export async function exportPanelPng(element, fileName = 'student-360-chart.png') { const { default: html2canvas } = await import('html2canvas'); const canvas = await html2canvas(element, { backgroundColor: '#ffffff', scale: 2 }); const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png')); if (!blob)
    throw new Error('PNG export did not produce an image'); saveBlob(blob, fileName); }

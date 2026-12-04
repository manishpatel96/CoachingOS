const PDFDocument = require('pdfkit');

function formatCurrency(num) {
  return `INR ${Number(num || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function streamFeeReceiptPdf(res, { tenant, payment, student, account, parent }) {
  const doc = new PDFDocument({ margin: 45, size: 'A4' });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="Receipt-${payment.receipt_no}.pdf"`
  );
  doc.pipe(res);

  // Header Banner
  doc.rect(45, 40, 505, 78).fill('#1d4ed8');
  doc.fillColor('#ffffff').fontSize(20).font('Helvetica-Bold').text(tenant.name || 'CoachingOS Institute', 62, 56);
  doc.fontSize(10).font('Helvetica').text(
    [tenant.address, tenant.city, tenant.state, tenant.phone].filter(Boolean).join(' • '),
    62,
    84
  );
  doc.fontSize(12).font('Helvetica-Bold').text('OFFICIAL FEE RECEIPT', 385, 62, { align: 'right', width: 150 });
  doc.fontSize(9).font('Helvetica').text(`Receipt #: ${payment.receipt_no}`, 385, 82, { align: 'right', width: 150 });

  doc.fillColor('#0f172a');
  let y = 140;

  // Details Box
  doc.roundedRect(45, y, 505, 105, 6).strokeColor('#cbd5e1').lineWidth(1).stroke();
  doc.fontSize(10).font('Helvetica-Bold').text('Student & Enrollment Details', 60, y + 12);
  doc.font('Helvetica').fontSize(10);
  doc.text(`Student Name: ${student.name}`, 60, y + 32);
  doc.text(`Enrollment ID: ${student.enrollment_id}`, 60, y + 48);
  doc.text(`Batch: ${student.batch_name || 'Assigned Batch'}`, 60, y + 64);
  doc.text(`Parent / Guardian: ${parent?.name || 'N/A'} (${parent?.phone || student.phone})`, 60, y + 80);

  doc.text(`Payment Date: ${new Date(payment.paid_at).toLocaleDateString('en-IN')}`, 330, y + 32);
  doc.text(`Payment Method: ${String(payment.payment_method).toUpperCase()}`, 330, y + 48);
  doc.text(`Transaction Ref: ${payment.transaction_ref || 'CASH-COUNTER'}`, 330, y + 64);
  doc.text(`Status: ${String(payment.verification_status).toUpperCase()}`, 330, y + 80);

  y += 128;

  // Payment Table Header
  doc.rect(45, y, 505, 28).fill('#f1f5f9');
  doc.fillColor('#1e293b').font('Helvetica-Bold').fontSize(10);
  doc.text('Description', 60, y + 9);
  doc.text('Amount', 440, y + 9, { align: 'right', width: 95 });

  y += 28;
  doc.rect(45, y, 505, 36).strokeColor('#e2e8f0').stroke();
  doc.fillColor('#0f172a').font('Helvetica').fontSize(10);
  doc.text(payment.notes || 'Tuition / Coaching Fee Installment', 60, y + 12);
  doc.font('Helvetica-Bold').text(formatCurrency(payment.amount), 420, y + 12, { align: 'right', width: 115 });

  y += 56;
  const remaining = Math.max(0, Number(account?.net_fee || 0) - Number(account?.paid_amount || 0));
  doc.roundedRect(300, y, 250, 74, 6).fill('#f8fafc').strokeColor('#cbd5e1').stroke();
  doc.fillColor('#334155').font('Helvetica').fontSize(10);
  doc.text(`Net Annual Fee:`, 315, y + 14);
  doc.text(formatCurrency(account?.net_fee || payment.amount), 430, y + 14, { align: 'right', width: 105 });
  doc.text(`Total Paid Till Date:`, 315, y + 32);
  doc.text(formatCurrency(account?.paid_amount || payment.amount), 430, y + 32, { align: 'right', width: 105 });
  doc.font('Helvetica-Bold').fillColor('#1d4ed8').text(`Balance Due:`, 315, y + 50);
  doc.text(formatCurrency(remaining), 430, y + 50, { align: 'right', width: 105 });

  doc.fillColor('#64748b').font('Helvetica').fontSize(9).text(
    'This is a computer-generated receipt issued via CoachingOS ERP. No physical signature required.',
    45,
    740,
    { align: 'center', width: 505 }
  );

  doc.end();
}

function streamRankCardPdf(res, { tenant, exam, student, result, marks }) {
  const doc = new PDFDocument({ margin: 45, size: 'A4' });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="RankCard-${student.enrollment_id}-Exam${exam.id}.pdf"`
  );
  doc.pipe(res);

  // Header
  doc.rect(45, 40, 505, 82).fill('#0f172a');
  doc.fillColor('#ffffff').fontSize(20).font('Helvetica-Bold').text(tenant.name || 'CoachingOS Institute', 62, 54);
  doc.fontSize(10).font('Helvetica').text('ACADEMIC PERFORMANCE & OFFICIAL RANK CARD', 62, 80);
  doc.fontSize(9).fillColor('#93c5fd').text(
    [tenant.city, tenant.state, tenant.phone].filter(Boolean).join(' • '),
    62,
    98
  );

  // Rank Badge
  doc.roundedRect(435, 52, 100, 56, 8).fill('#1d4ed8');
  doc.fillColor('#ffffff').fontSize(9).font('Helvetica').text('EXAM RANK', 435, 60, { width: 100, align: 'center' });
  doc.fontSize(22).font('Helvetica-Bold').text(`#${result?.rank_in_exam || '-'}`, 435, 76, { width: 100, align: 'center' });

  let y = 142;
  doc.fillColor('#0f172a').roundedRect(45, y, 505, 86, 6).strokeColor('#cbd5e1').stroke();
  doc.font('Helvetica-Bold').fontSize(11).text(exam.title, 60, y + 12);
  doc.font('Helvetica').fontSize(10);
  doc.text(`Student Name: ${student.name}`, 60, y + 34);
  doc.text(`Enrollment ID: ${student.enrollment_id}`, 60, y + 52);
  doc.text(`Batch: ${student.batch_name || 'N/A'}`, 60, y + 68);
  doc.text(`Exam Date: ${new Date(exam.exam_date).toLocaleDateString('en-IN')}`, 340, y + 34);
  doc.text(`Result Status: ${String(result?.result_status || 'PASS').toUpperCase()}`, 340, y + 52);
  doc.text(`Grade: ${result?.grade || 'A'}`, 340, y + 68);

  y += 108;

  // Marks Table
  doc.rect(45, y, 505, 28).fill('#1d4ed8');
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(10);
  doc.text('Subject', 60, y + 9);
  doc.text('Max Marks', 250, y + 9, { width: 70, align: 'right' });
  doc.text('Passing', 330, y + 9, { width: 65, align: 'right' });
  doc.text('Obtained', 405, y + 9, { width: 65, align: 'right' });
  doc.text('Status', 480, y + 9, { width: 55, align: 'center' });

  y += 28;
  for (const m of marks) {
    doc.rect(45, y, 505, 28).strokeColor('#e2e8f0').stroke();
    doc.fillColor('#0f172a').font('Helvetica').fontSize(10);
    doc.text(m.subject_name, 60, y + 9);
    doc.text(String(m.max_marks), 250, y + 9, { width: 70, align: 'right' });
    doc.text(String(m.passing_marks), 330, y + 9, { width: 65, align: 'right' });
    doc.font('Helvetica-Bold').text(m.is_absent ? 'AB' : String(m.marks_obtained), 405, y + 9, { width: 65, align: 'right' });
    const passed = !m.is_absent && Number(m.marks_obtained) >= Number(m.passing_marks);
    doc.fillColor(passed ? '#16a34a' : '#dc2626').text(passed ? 'PASS' : 'FAIL', 480, y + 9, { width: 55, align: 'center' });
    y += 28;
  }

  y += 18;
  doc.roundedRect(45, y, 505, 58, 6).fill('#f8fafc').strokeColor('#cbd5e1').stroke();
  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(11);
  doc.text(`Total Marks: ${result?.total_marks || 0} / ${result?.max_total_marks || 0}`, 62, y + 22);
  doc.text(`Percentage: ${result?.percentage || 0}%`, 270, y + 22);
  doc.fillColor('#1d4ed8').text(`Rank: #${result?.rank_in_exam || '-'}`, 430, y + 22);

  doc.fillColor('#64748b').font('Helvetica').fontSize(9).text(
    'Generated by CoachingOS Examination Engine • Verified Digital Rank Card',
    45,
    740,
    { align: 'center', width: 505 }
  );

  doc.end();
}

function streamAnalyticsSummaryPdf(res, { tenant, kpis, batchPerformance, teacherWorkload }) {
  const doc = new PDFDocument({ margin: 45, size: 'A4' });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename="CoachingOS-Analytics-Report.pdf"');
  doc.pipe(res);

  doc.rect(45, 40, 505, 68).fill('#1d4ed8');
  doc.fillColor('#ffffff').fontSize(18).font('Helvetica-Bold').text(`${tenant.name} — Reports & Analytics`, 60, 54);
  doc.fontSize(10).font('Helvetica').text(`Generated on ${new Date().toLocaleString('en-IN')}`, 60, 80);

  let y = 130;
  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(12).text('Executive KPI Summary', 45, y);
  y += 22;

  const cards = [
    ['Total Students', String(kpis.totalStudents)],
    ['Average Attendance', `${kpis.avgAttendance}%`],
    ['Fees Collected', formatCurrency(kpis.feesCollected)],
    ['Exam Pass Rate', `${kpis.examPassRate}%`],
  ];
  cards.forEach(([label, val], i) => {
    const x = 45 + i * 128;
    doc.roundedRect(x, y, 120, 52, 6).fill('#f8fafc').strokeColor('#cbd5e1').stroke();
    doc.fillColor('#64748b').font('Helvetica').fontSize(8).text(label, x + 10, y + 10);
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(11).text(val, x + 10, y + 26);
  });

  y += 75;
  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(12).text('Batch-wise Performance', 45, y);
  y += 20;
  doc.rect(45, y, 505, 24).fill('#f1f5f9');
  doc.fillColor('#1e293b').font('Helvetica-Bold').fontSize(9);
  doc.text('Batch', 55, y + 7);
  doc.text('Students', 245, y + 7);
  doc.text('Attendance', 325, y + 7);
  doc.text('Avg Score', 405, y + 7);
  doc.text('Pass Rate', 485, y + 7);

  y += 24;
  for (const b of batchPerformance.slice(0, 10)) {
    doc.rect(45, y, 505, 22).strokeColor('#e2e8f0').stroke();
    doc.fillColor('#0f172a').font('Helvetica').fontSize(9);
    doc.text(b.batchName, 55, y + 6, { width: 185 });
    doc.text(String(b.totalStudents), 255, y + 6);
    doc.text(`${b.avgAttendance}%`, 330, y + 6);
    doc.text(`${b.avgTestScore}%`, 410, y + 6);
    doc.text(`${b.passRate}%`, 490, y + 6);
    y += 22;
  }

  y += 22;
  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(12).text('Teacher Workload Summary', 45, y);
  y += 18;
  for (const t of teacherWorkload.slice(0, 8)) {
    doc.font('Helvetica').fontSize(9).fillColor('#0f172a').text(
      `${t.name} (${t.subject || 'Faculty'}) — ${t.classes} batches, ${t.students} students, ${t.assignments} assignments (${t.workloadPct}% load)`,
      45,
      y
    );
    y += 16;
  }

  doc.end();
}

function streamOnlineTestMarksheetPdf(res, { tenant, test, student, attempt, answers }) {
  const doc = new PDFDocument({ margin: 45, size: 'A4' });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="Test-Marksheet-${student.enrollment_id}-T${test.id}.pdf"`
  );
  doc.pipe(res);

  doc.rect(45, 40, 505, 82).fill(tenant.primary_color || '#1d4ed8');
  doc.fillColor('#ffffff').fontSize(19).font('Helvetica-Bold').text(tenant.name || 'CoachingOS Institute', 62, 54);
  doc.fontSize(10).font('Helvetica').text('AI ONLINE EXAMINATION — OFFICIAL SCORECARD & RANK REPORT', 62, 80);
  doc.fontSize(9).text([tenant.city, tenant.state, tenant.phone].filter(Boolean).join(' • '), 62, 98);

  doc.roundedRect(435, 52, 100, 56, 8).fill('#0f172a');
  doc.fillColor('#ffffff').fontSize(9).font('Helvetica').text('TEST RANK', 435, 60, { width: 100, align: 'center' });
  doc.fontSize(22).font('Helvetica-Bold').text(`#${attempt.rank_in_test || '-'}`, 435, 76, { width: 100, align: 'center' });

  let y = 142;
  doc.fillColor('#0f172a').roundedRect(45, y, 505, 92, 6).strokeColor('#cbd5e1').stroke();
  doc.font('Helvetica-Bold').fontSize(12).text(test.title, 60, y + 12);
  doc.font('Helvetica').fontSize(10);
  doc.text(`Student: ${student.name} (${student.enrollment_id})`, 60, y + 34);
  doc.text(`Subject: ${test.subject}`, 60, y + 52);
  doc.text(`Submitted: ${new Date(attempt.submitted_at || attempt.created_at).toLocaleString('en-IN')}`, 60, y + 70);

  doc.text(`Score: ${attempt.score} / ${attempt.max_score}`, 355, y + 34);
  doc.text(`Percentage: ${attempt.percentage}%`, 355, y + 52);
  doc.text(`Tab Switches / Copy Blocks: ${attempt.tab_switch_count} / ${attempt.copy_attempt_count}`, 355, y + 70);

  y += 112;
  doc.rect(45, y, 505, 24).fill('#f1f5f9');
  doc.fillColor('#1e293b').font('Helvetica-Bold').fontSize(9);
  doc.text('Q#', 55, y + 7);
  doc.text('Question Summary', 85, y + 7);
  doc.text('Your Ans', 375, y + 7);
  doc.text('Key', 435, y + 7);
  doc.text('Marks', 485, y + 7, { width: 50, align: 'right' });

  y += 24;
  for (let i = 0; i < Math.min(answers.length, 15); i++) {
    const a = answers[i];
    if (y > 700) break;
    doc.rect(45, y, 505, 26).strokeColor('#e2e8f0').stroke();
    doc.fillColor('#0f172a').font('Helvetica').fontSize(8.5);
    doc.text(String(i + 1), 55, y + 8);
    doc.text(String(a.question_text || '').slice(0, 56), 85, y + 8, { width: 280 });
    doc.text(a.selected_option || '-', 388, y + 8);
    doc.text(test.protect_answer_key ? 'Protected' : a.correct_option, 435, y + 8);
    doc.fillColor(a.is_correct ? '#16a34a' : '#dc2626').font('Helvetica-Bold').text(
      String(a.marks_awarded),
      485,
      y + 8,
      { width: 50, align: 'right' }
    );
    y += 26;
  }

  doc.fillColor('#64748b').font('Helvetica').fontSize(9).text(
    'Generated by CoachingOS AI Online Examination Engine • Automated Parent WhatsApp Reporting',
    45,
    745,
    { align: 'center', width: 505 }
  );
  doc.end();
}

module.exports = {
  streamFeeReceiptPdf,
  streamRankCardPdf,
  streamAnalyticsSummaryPdf,
  streamOnlineTestMarksheetPdf,
};

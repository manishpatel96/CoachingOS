const env = require('../../config/env');

const BUILTIN_QUESTION_LIBRARY = {
  mathematics: [
    {
      topic: 'Quadratic Equations',
      difficulty: 'medium',
      question_text: 'If the roots of the quadratic equation x^2 - 5x + k = 0 differ by 1, what is the value of k?',
      option_a: '4',
      option_b: '6',
      option_c: '8',
      option_d: '12',
      correct_option: 'B',
      explanation: 'Let roots be a and a+1. Sum = 2a+1 = 5 => a = 2. Product k = 2 * 3 = 6.',
    },
    {
      topic: 'Trigonometry',
      difficulty: 'easy',
      question_text: 'If sin(θ) + cos(θ) = √2, what is the value of tan(θ) + cot(θ)?',
      option_a: '1',
      option_b: '2',
      option_c: '√2',
      option_d: '4',
      correct_option: 'B',
      explanation: 'Squaring gives 1 + 2sinθcosθ = 2 => sinθcosθ = 1/2. tanθ + cotθ = 1/(sinθcosθ) = 2.',
    },
    {
      topic: 'Arithmetic Progressions',
      difficulty: 'medium',
      question_text: 'The 10th term of an AP is 52 and the 17th term is 20 more than the 13th term. Find the AP first term.',
      option_a: '7',
      option_b: '12',
      option_c: '5',
      option_d: '9',
      correct_option: 'A',
      explanation: 'a17 - a13 = 4d = 20 => d = 5. a + 9(5) = 52 => a = 7.',
    },
    {
      topic: 'Coordinate Geometry',
      difficulty: 'hard',
      question_text: 'What is the area of the triangle formed by points (0, 0), (4, 0), and (2, 6)?',
      option_a: '10 sq units',
      option_b: '12 sq units',
      option_c: '14 sq units',
      option_d: '24 sq units',
      correct_option: 'B',
      explanation: 'Base = 4 along x-axis, height = 6. Area = 1/2 * 4 * 6 = 12 sq units.',
    },
    {
      topic: 'Calculus & Derivatives',
      difficulty: 'medium',
      question_text: 'What is the derivative of f(x) = 3x^4 - 2x^2 + 7x - 5 at x = 1?',
      option_a: '15',
      option_b: '17',
      option_c: '12',
      option_d: '19',
      correct_option: 'A',
      explanation: "f'(x) = 12x^3 - 4x + 7. At x = 1, 12 - 4 + 7 = 15.",
    },
  ],
  physics: [
    {
      topic: 'Laws of Motion',
      difficulty: 'easy',
      question_text: 'A 5 kg block is accelerated at 4 m/s^2 on a frictionless surface. What net force acts on it?',
      option_a: '1.25 N',
      option_b: '9 N',
      option_c: '20 N',
      option_d: '25 N',
      correct_option: 'C',
      explanation: 'By Newton Second Law, F = m * a = 5 * 4 = 20 N.',
    },
    {
      topic: 'Kinematics',
      difficulty: 'medium',
      question_text: 'A ball is thrown vertically upwards with velocity 20 m/s (g = 10 m/s^2). Maximum height reached is:',
      option_a: '10 m',
      option_b: '20 m',
      option_c: '40 m',
      option_d: '15 m',
      correct_option: 'B',
      explanation: 'H = u^2 / (2g) = 400 / 20 = 20 m.',
    },
    {
      topic: 'Current Electricity',
      difficulty: 'medium',
      question_text: 'Three resistors of 6 Ω each are connected in parallel. Their equivalent resistance is:',
      option_a: '18 Ω',
      option_b: '3 Ω',
      option_c: '2 Ω',
      option_d: '6 Ω',
      correct_option: 'C',
      explanation: '1/Req = 1/6 + 1/6 + 1/6 = 3/6 = 1/2 => Req = 2 Ω.',
    },
    {
      topic: 'Optics',
      difficulty: 'hard',
      question_text: 'The focal length of a convex lens is 25 cm. What is its power in Diopters?',
      option_a: '+2.5 D',
      option_b: '+4.0 D',
      option_c: '-4.0 D',
      option_d: '+0.4 D',
      correct_option: 'B',
      explanation: 'Power P = 100 / f(cm) = 100 / 25 = +4.0 D.',
    },
  ],
  chemistry: [
    {
      topic: 'Atomic Structure',
      difficulty: 'easy',
      question_text: 'Which quantum number determines the three-dimensional shape of an atomic orbital?',
      option_a: 'Principal quantum number (n)',
      option_b: 'Azimuthal quantum number (l)',
      option_c: 'Magnetic quantum number (m)',
      option_d: 'Spin quantum number (s)',
      correct_option: 'B',
      explanation: 'Azimuthal quantum number (l) defines the subshell and orbital shape (s, p, d, f).',
    },
    {
      topic: 'Acids, Bases & Salts',
      difficulty: 'medium',
      question_text: 'What is the pH of a 0.001 M HCl aqueous solution at 25°C?',
      option_a: '1',
      option_b: '2',
      option_c: '3',
      option_d: '4',
      correct_option: 'C',
      explanation: '[H+] = 10^-3 M, so pH = -log10(10^-3) = 3.',
    },
    {
      topic: 'Chemical Bonding',
      difficulty: 'medium',
      question_text: 'What is the hybridization of the central carbon atom in methane (CH4)?',
      option_a: 'sp',
      option_b: 'sp2',
      option_c: 'sp3',
      option_d: 'dsp2',
      correct_option: 'C',
      explanation: 'CH4 has 4 sigma bonds and 0 lone pairs, giving tetrahedral sp3 hybridization.',
    },
  ],
  biology: [
    {
      topic: 'Cell Biology',
      difficulty: 'easy',
      question_text: 'Which organelle is responsible for ATP synthesis via oxidative phosphorylation in eukaryotic cells?',
      option_a: 'Golgi Apparatus',
      option_b: 'Mitochondria',
      option_c: 'Lysosome',
      option_d: 'Ribosome',
      correct_option: 'B',
      explanation: 'Mitochondria generate most of the cellular ATP through aerobic respiration.',
    },
    {
      topic: 'Genetics',
      difficulty: 'medium',
      question_text: 'In a Mendelian monohybrid cross between two heterozygous tall pea plants (Tt x Tt), the phenotypic ratio is:',
      option_a: '1:2:1',
      option_b: '3:1',
      option_c: '9:3:3:1',
      option_d: '2:1',
      correct_option: 'B',
      explanation: 'Three-fourths show dominant tall phenotype (TT, Tt) and one-fourth dwarf (tt), i.e., 3:1.',
    },
  ],
};

function buildDynamicFallbackQuestions({ subject, topic, difficulty, count, marks, negativeMarks }) {
  const subjKey = String(subject || 'mathematics').toLowerCase();
  let pool = [];
  for (const [k, items] of Object.entries(BUILTIN_QUESTION_LIBRARY)) {
    if (subjKey.includes(k) || k.includes(subjKey)) {
      pool = items;
      break;
    }
  }
  if (!pool.length) {
    pool = [
      ...BUILTIN_QUESTION_LIBRARY.mathematics,
      ...BUILTIN_QUESTION_LIBRARY.physics,
      ...BUILTIN_QUESTION_LIBRARY.chemistry,
    ];
  }

  const results = [];
  for (let i = 0; i < count; i++) {
    const base = pool[i % pool.length];
    if (i < pool.length) {
      results.push({
        subject,
        topic: topic || base.topic,
        difficulty: difficulty || base.difficulty,
        question_text: base.question_text,
        option_a: base.option_a,
        option_b: base.option_b,
        option_c: base.option_c,
        option_d: base.option_d,
        correct_option: base.correct_option,
        explanation: base.explanation,
        marks,
        negative_marks: negativeMarks,
      });
    } else {
      // Dynamic arithmetic/conceptual variation when count exceeds static pool
      const a = 2 + (i % 5);
      const b = 3 + (i % 7);
      const ans = a * b + a;
      results.push({
        subject,
        topic: topic || `${subject} Practice Set`,
        difficulty: difficulty || 'medium',
        question_text: `[${topic || subject} #${i + 1}] Evaluate the expression ${a} × (${b} + 1) used in the problem derivation:`,
        option_a: String(ans - 2),
        option_b: String(ans),
        option_c: String(ans + 3),
        option_d: String(a * b),
        correct_option: 'B',
        explanation: `Using distributive property: ${a} × (${b} + 1) = ${a} × ${b + 1} = ${ans}.`,
        marks,
        negative_marks: negativeMarks,
      });
    }
  }
  return results;
}

async function generateMcqQuestions({
  subject,
  topic,
  difficulty = 'medium',
  count = 5,
  marks = 4,
  negativeMarks = 1,
  customPrompt = '',
  apiKeyOverride = '',
}) {
  const apiKey = apiKeyOverride || env.integrations.geminiApiKey;
  if (apiKey) {
    try {
      const prompt = `Generate ${count} high-quality multiple-choice exam questions for coaching students.
Subject: ${subject}
Topic: ${topic}
Difficulty: ${difficulty}
${customPrompt ? `Additional Instructions: ${customPrompt}` : ''}
Return ONLY a JSON array of objects, each with exact keys:
question_text, option_a, option_b, option_c, option_d, correct_option (one of "A","B","C","D"), explanation.`;

      const resp = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.5 },
          }),
        }
      );

      if (resp.ok) {
        const json = await resp.json();
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return {
            provider: 'gemini-2.0-flash',
            questions: parsed.slice(0, count).map((q) => ({
              subject,
              topic,
              difficulty,
              question_text: String(q.question_text || ''),
              option_a: String(q.option_a || ''),
              option_b: String(q.option_b || ''),
              option_c: String(q.option_c || ''),
              option_d: String(q.option_d || ''),
              correct_option: ['A', 'B', 'C', 'D'].includes(String(q.correct_option).toUpperCase())
                ? String(q.correct_option).toUpperCase()
                : 'A',
              explanation: String(q.explanation || ''),
              marks,
              negative_marks: negativeMarks,
            })),
          };
        }
      }
    } catch (err) {
      console.warn('Gemini API fallback triggered:', err.message);
    }
  }

  return {
    provider: 'coachingos_ai_studio_engine',
    questions: buildDynamicFallbackQuestions({ subject, topic, difficulty, count, marks, negativeMarks }),
  };
}

module.exports = { generateMcqQuestions };

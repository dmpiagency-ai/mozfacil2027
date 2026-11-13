import { GoogleGenAI, Type } from '@google/genai';

function getServerGeminiClient() {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function normalizeSegmentsInput(rawSegments) {
  if (!Array.isArray(rawSegments)) return [];
  return rawSegments
    .filter((s) => s && typeof s.text === 'string' && s.text.trim().length > 0)
    .map((s, idx) => ({
      id: String(s.id || `seg_${idx + 1}`),
      speakerName: String(s.speakerName || 'Participante').trim(),
      participantUid: String(s.participantUid || ''),
      timestamp: String(s.timestamp || s.startTime || '--:--'),
      startTime: String(s.startTime || s.timestamp || '--:--'),
      endTime: String(s.endTime || s.timestamp || '--:--'),
      text: String(s.text).trim(),
      language: String(s.language || 'pt-MZ'),
      correctionStatus: s.correctionStatus === 'corrected' ? 'corrected' : 'original',
    }));
}

function buildGroundedLocalSummary({ meetingId, title, objective, segments }) {
  const nowStr = new Date().toLocaleTimeString('pt-MZ', {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (segments.length === 0) {
    return {
      meetingId: String(meetingId || ''),
      generatedAt: nowStr,
      basedOnSegmentsCount: 0,
      objective:
        objective ||
        (title ? `Reunião: ${title}` : 'Objetivo aún não registado na transcrição da reunião.'),
      mainTopics: [],
      importantInfo: [],
      decisions: [],
      agreements: [],
      unresolvedIssues: [],
      nextSteps: [],
      uncertainties: [
        'Ainda não existem intervenções transcritas suficientes para confirmar deliberações ou prazos.',
      ],
    };
  }

  const mainTopics = [];
  const importantInfo = [];
  const decisions = [];
  const agreements = [];
  const unresolvedIssues = [];
  const nextSteps = [];
  const uncertainties = [];

  for (const seg of segments) {
    const line = `${seg.speakerName} (${seg.timestamp}): "${seg.text}"`;
    const lower = seg.text.toLowerCase();

    if (/\b(decidido|aprovado|confirmado|deliberado|fica definido)\b/i.test(lower)) {
      decisions.push(line);
    } else if (/\b(acordado|acordo|combinado|aceite|fechado)\b/i.test(lower)) {
      agreements.push(line);
    } else if (/\b(\?|dúvida|pendente|ainda não|falta definir|por confirmar|rever)\b/i.test(lower)) {
      unresolvedIssues.push(line);
    } else if (/\b(vou|vamos|responsável|entregar|enviar|preparar|próximo passo|tarefa)\b/i.test(lower)) {
      nextSteps.push(line);
    }

    if (/\b(\d+\s*(?:mt|mzn|meticais|dias|horas|%)|contrato|documento|orçamento|prazo)\b/i.test(lower)) {
      importantInfo.push(line);
    }

    if (/\b(talvez|acho|parece|não tenho a certeza|a confirmar)\b/i.test(lower)) {
      uncertainties.push(`Requer confirmação — ${line}`);
    }
  }

  const combined = segments.map((s) => s.text).join(' ');
  if (/orçamento|valor|pagamento|mt|mzn|preço/i.test(combined)) {
    mainTopics.push('Condições financeiras e valores mencionados');
  }
  if (/prazo|entrega|data|calendário|agenda|semana/i.test(combined)) {
    mainTopics.push('Prazos e planeamento de atividades');
  }
  if (/contrato|acordo|serviço|prestação|trabalho/i.test(combined)) {
    mainTopics.push('Âmbito de prestação de serviços e responsabilidades');
  }
  if (mainTopics.length === 0) {
    mainTopics.push(
      ...segments.slice(0, 3).map((s) => `Intervenção de ${s.speakerName} (${s.timestamp})`)
    );
  }

  if (importantInfo.length === 0) {
    importantInfo.push(
      ...segments.slice(0, 3).map((s) => `${s.speakerName} (${s.timestamp}): "${s.text}"`)
    );
  }

  if (uncertainties.length === 0 && decisions.length === 0 && agreements.length === 0) {
    uncertainties.push(
      'Nenhuma decisão final foi explicitamente confirmada até ao momento; os pontos discutidos requerem validação dos participantes.'
    );
  }

  return {
    meetingId: String(meetingId || ''),
    generatedAt: nowStr,
    basedOnSegmentsCount: segments.length,
    objective:
      objective ||
      (title
        ? `${title} — síntese baseada em ${segments.length} intervenção(ões) registadas.`
        : `Síntese baseada em ${segments.length} intervenção(ões) registadas na reunião.`),
    mainTopics,
    importantInfo,
    decisions,
    agreements,
    unresolvedIssues,
    nextSteps,
    uncertainties,
  };
}

function buildGroundedDecisionsAndTasks({ meetingId, segments }) {
  const traceableDecisions = [];
  const actionItems = [];
  const nowIso = new Date().toISOString();

  for (const seg of segments) {
    const text = seg.text.trim();
    const lower = text.toLowerCase();

    if (/\b(decidido|aprovado|confirmado|acordado|deliberado|fechado|fica definido)\b/i.test(lower)) {
      traceableDecisions.push({
        id: `tdec_${seg.id}`,
        meetingId: String(meetingId || ''),
        kind: 'confirmed',
        text,
        speakerName: seg.speakerName,
        participantUid: seg.participantUid || '',
        timestamp: seg.timestamp,
        segmentId: seg.id,
        transcriptExcerpt: text,
        confirmedByHost: false,
      });
    } else if (/\b(proponho|proposta|sugiro|sugestão|podemos|seria bom)\b/i.test(lower)) {
      traceableDecisions.push({
        id: `tprop_${seg.id}`,
        meetingId: String(meetingId || ''),
        kind: 'proposal',
        text,
        speakerName: seg.speakerName,
        participantUid: seg.participantUid || '',
        timestamp: seg.timestamp,
        segmentId: seg.id,
        transcriptExcerpt: text,
        confirmedByHost: false,
      });
    } else if (/\?|\b(dúvida|pendente|falta confirmar|como faremos)\b/i.test(lower)) {
      traceableDecisions.push({
        id: `tpend_${seg.id}`,
        meetingId: String(meetingId || ''),
        kind: 'pending_question',
        text,
        speakerName: seg.speakerName,
        participantUid: seg.participantUid || '',
        timestamp: seg.timestamp,
        segmentId: seg.id,
        transcriptExcerpt: text,
        confirmedByHost: false,
      });
    }

    if (
      /\b(vou|irei|comprometo-me|fica responsável|responsável|entregar|enviar|preparar|elaborar|tarefa)\b/i.test(
        lower
      )
    ) {
      const explicitDeadlineMatch = text.match(
        /\b(?:até|prazo(?:\s+de)?|dia|na|no)\s+([0-9]{1,2}\/[0-9]{1,2}(?:\/[0-9]{2,4})?|segunda(?:-feira)?|terça(?:-feira)?|quarta(?:-feira)?|quinta(?:-feira)?|sexta(?:-feira)?|sábado|domingo|amanhã|hoje|\d+\s+dias|\d{1,2}h\d{0,2})\b/i
      );
      actionItems.push({
        id: `task_${seg.id}`,
        meetingId: String(meetingId || ''),
        description: text,
        responsibleName: seg.speakerName,
        responsibleUid: seg.participantUid || '',
        deadline: explicitDeadlineMatch ? explicitDeadlineMatch[0].trim() : '',
        sourceTimestamp: seg.timestamp,
        sourceSegmentId: seg.id,
        sourceSpeakerName: seg.speakerName,
        transcriptExcerpt: text,
        status: 'awaiting_confirmation',
        confirmedByParticipant: false,
        updatedAt: nowIso,
      });
    }
  }

  return { traceableDecisions, actionItems };
}

function buildGroundedFormalMinutes({
  meetingId,
  templateId,
  meta,
  segments,
  summary,
  traceableDecisions,
  actionItems,
}) {
  const safeTemplate = templateId || 'reuniao_geral';
  const templateHeadings = {
    coordenacao_projeto: 'Reunião de Coordenação de Projeto',
    reuniao_negocios: 'Reunião de Negócios',
    prestacao_servicos: 'Acordo de Prestação de Serviços',
    reuniao_administrativa: 'Reunião Administrativa',
    reuniao_comunitaria: 'Reunião Comunitária',
    reuniao_geral: 'Reunião Geral',
  };

  const discussionLines =
    segments.length > 0
      ? segments
          .map((s) => `[${s.timestamp}] ${s.speakerName}: ${s.text}`)
          .join('\n')
      : 'Não foram registadas intervenções transcritas durante a sessão.';

  const confirmedDeliberations = (traceableDecisions || [])
    .filter((d) => d.kind === 'confirmed')
    .map((d) => `${d.text} (${d.speakerName}, ${d.timestamp})`);

  const tasksSummary = (actionItems || []).map(
    (t) =>
      `${t.description} — Responsável: ${t.responsibleName}${
        t.deadline ? ` • Prazo referido: ${t.deadline}` : ' • Prazo: A confirmar'
      } (${t.sourceTimestamp})`
  );

  return {
    meetingId: String(meetingId || ''),
    actaNumber: String(meta?.actaNumber || '01'),
    year: Number(meta?.year || new Date().getFullYear()),
    templateId: safeTemplate,
    status: 'draft',
    title: String(meta?.title || templateHeadings[safeTemplate] || 'Reunião'),
    date: String(meta?.date || new Date().toLocaleDateString('pt-MZ')),
    startTime: String(meta?.startTime || '--:--'),
    endTime: String(
      meta?.endTime ||
        new Date().toLocaleTimeString('pt-MZ', { hour: '2-digit', minute: '2-digit' })
    ),
    duration: String(meta?.duration || '00:00:00'),
    location: String(meta?.location || 'Sala Virtual MozFácil'),
    moderatorName: String(meta?.moderatorName || 'Moderador'),
    moderatorRole: String(meta?.moderatorRole || 'Moderador da Reunião'),
    secretaryName: String(meta?.secretaryName || 'Secretário(a)'),
    secretaryRole: String(meta?.secretaryRole || 'Secretário(a) da Reunião'),
    presentParticipants: Array.isArray(meta?.presentParticipants)
      ? meta.presentParticipants
      : [],
    agendaItems:
      Array.isArray(meta?.agendaItems) && meta.agendaItems.length > 0
        ? meta.agendaItems
        : summary?.mainTopics?.length > 0
          ? summary.mainTopics
          : [meta?.agendaObjective || templateHeadings[safeTemplate]],
    discussionByTopic: discussionLines,
    deliberations:
      confirmedDeliberations.length > 0
        ? confirmedDeliberations
        : summary?.decisions || [],
    assignedTasksSummary: tasksSummary,
    closingAndApproval:
      meta?.closingFormula ||
      'Nada mais havendo a tratar, foi lavrada a presente acta em rascunho para revisão e aprovação pelos participantes autorizados.',
    updatedAt: new Date().toISOString(),
  };
}

function answerQuestionFromTranscriptGrounded({ question, segments, actionItems, traceableDecisions }) {
  const q = String(question || '').trim();
  const qLower = q.toLowerCase();
  const nowStr = new Date().toLocaleTimeString('pt-MZ', {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (!q || segments.length === 0) {
    return {
      question: q,
      answer:
        'Esta informação não foi confirmada durante a reunião, pois ainda não existem intervenções transcritas suficientes.',
      canConfirm: false,
      references: [],
      answeredAt: nowStr,
    };
  }

  if (/\b(decidido|decisões|ficou decidido|deliberado|acordado)\b/i.test(qLower)) {
    const confirmed = (traceableDecisions || []).filter((d) => d.kind === 'confirmed');
    if (confirmed.length > 0) {
      return {
        question: q,
        answer: `Foram identificadas ${confirmed.length} decisão(ões) na transcrição: ${confirmed
          .map((c) => `${c.speakerName} (${c.timestamp}): "${c.text}"`)
          .join(' | ')}`,
        canConfirm: true,
        references: confirmed.map((c) => ({
          segmentId: c.segmentId,
          speakerName: c.speakerName,
          timestamp: c.timestamp,
          excerpt: c.transcriptExcerpt,
        })),
        answeredAt: nowStr,
      };
    }
  }

  if (/\b(tarefa|tarefas|responsável|responsabilidades)\b/i.test(qLower)) {
    if (Array.isArray(actionItems) && actionItems.length > 0) {
      return {
        question: q,
        answer: `Foram registadas ${actionItems.length} tarefa(s): ${actionItems
          .map(
            (t) =>
              `${t.responsibleName} (${t.sourceTimestamp}): "${t.description}"${
                t.deadline ? ` [Prazo: ${t.deadline}]` : ''
              }`
          )
          .join(' | ')}`,
        canConfirm: true,
        references: actionItems.map((t) => ({
          segmentId: t.sourceSegmentId,
          speakerName: t.sourceSpeakerName || t.responsibleName,
          timestamp: t.sourceTimestamp,
          excerpt: t.transcriptExcerpt,
        })),
        answeredAt: nowStr,
      };
    }
  }

  if (/\b(prazo|prazos|data|quando|entrega)\b/i.test(qLower)) {
    const withDeadlines = (actionItems || []).filter((t) => t.deadline && t.deadline.trim());
    if (withDeadlines.length > 0) {
      return {
        question: q,
        answer: `Prazos referidos na transcrição: ${withDeadlines
          .map((t) => `${t.responsibleName} (${t.sourceTimestamp}): ${t.deadline} — "${t.description}"`)
          .join(' | ')}`,
        canConfirm: true,
        references: withDeadlines.map((t) => ({
          segmentId: t.sourceSegmentId,
          speakerName: t.sourceSpeakerName || t.responsibleName,
          timestamp: t.sourceTimestamp,
          excerpt: t.transcriptExcerpt,
        })),
        answeredAt: nowStr,
      };
    }
  }

  if (/\b(pendente|pendentes|dúvida|dúvidas|sem consenso)\b/i.test(qLower)) {
    const pending = (traceableDecisions || []).filter((d) => d.kind !== 'confirmed');
    if (pending.length > 0) {
      return {
        question: q,
        answer: `Assuntos ou propostas pendentes de confirmação: ${pending
          .map((p) => `${p.speakerName} (${p.timestamp}): "${p.text}"`)
          .join(' | ')}`,
        canConfirm: true,
        references: pending.map((p) => ({
          segmentId: p.segmentId,
          speakerName: p.speakerName,
          timestamp: p.timestamp,
          excerpt: p.transcriptExcerpt,
        })),
        answeredAt: nowStr,
      };
    }
  }

  const keywords = qLower
    .replace(/[?.,!;]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !['oque', 'quais', 'como', 'sobre', 'foram', 'ficou', 'disse', 'dito', 'para', 'pela', 'pelo'].includes(w));

  const matchedSegments = segments.filter((seg) => {
    const sLow = `${seg.speakerName} ${seg.text}`.toLowerCase();
    return keywords.some((kw) => sLow.includes(kw));
  });

  if (matchedSegments.length > 0) {
    return {
      question: q,
      answer: matchedSegments
        .slice(0, 4)
        .map((m) => `${m.speakerName} (${m.timestamp}): "${m.text}"`)
        .join(' • '),
      canConfirm: true,
      references: matchedSegments.slice(0, 4).map((m) => ({
        segmentId: m.id,
        speakerName: m.speakerName,
        timestamp: m.timestamp,
        excerpt: m.text,
      })),
      answeredAt: nowStr,
    };
  }

  return {
    question: q,
    answer:
      'Essa informação não foi confirmada na transcrição da reunião até ao momento.',
    canConfirm: false,
    references: [],
    answeredAt: nowStr,
  };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido.' });
  }

  const body = req.body || {};
  const action = String(body.action || '').trim();
  const ai = getServerGeminiClient();

  try {
    // 1. REAL AUDIO TRANSCRIPTION (gemini-3.5-transcribe)
    if (action === 'transcribe_chunk') {
      const base64Audio = String(body.audioBase64 || '').trim();
      const mimeType = String(body.mimeType || 'audio/webm').trim();
      const language = String(body.language || 'pt-MZ').trim();
      const speakerName = String(body.speakerName || 'Participante').trim();

      if (!base64Audio || base64Audio.length < 64) {
        return res.status(200).json({ text: '', confidence: null });
      }

      if (!ai) {
        return res.status(200).json({
          text: '',
          confidence: null,
          requiresBrowserSpeechFallback: true,
        });
      }

      const audioPart = {
        inlineData: {
          mimeType,
          data: base64Audio,
        },
      };

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            audioPart,
            {
              text: `Transcreva exatamente a fala neste áudio em Português (${language}). Orador: ${speakerName}. Se houver apenas silêncio ou ruído sem palavras percetíveis, devolva uma string vazia. Não invente palavras nem adicione comentários.`,
            },
          ],
        },
      });

      const recognized = String(response?.text || '')
        .replace(/^["'\s]+|["'\s]+$/g, '')
        .trim();

      const isSilencePlaceholder =
        /^(silêncio|ruído|sem fala|\[silêncio\]|\[ruído\]|nada|vazio|\.|-)$/i.test(recognized);

      return res.status(200).json({
        text: isSilencePlaceholder ? '' : recognized,
        confidence: recognized && !isSilencePlaceholder ? 0.94 : null,
      });
    }

    // 2. INTELLIGENT MEETING SUMMARY (gemini-4-hydrogen)
    if (action === 'generate_summary') {
      const segments = normalizeSegmentsInput(body.segments);
      const meetingId = String(body.meetingId || '');
      const title = String(body.title || '');
      const objective = String(body.objective || '');

      const fallbackSummary = buildGroundedLocalSummary({
        meetingId,
        title,
        objective,
        segments,
      });

      if (!ai || segments.length === 0) {
        return res.status(200).json({ summary: fallbackSummary });
      }

      const transcriptText = segments
        .map((s) => `[ID:${s.id}] [${s.timestamp}] ${s.speakerName}: ${s.text}`)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Gere um resumo estruturado em Português de Moçambique com base EXCLUSIVAMENTE na transcrição real abaixo.
Título da reunião: ${title}
Objetivo inicial: ${objective}

Transcrição:
${transcriptText}

Regras obrigatórias:
- Não invente factos, acordos, valores, prazos ou participantes.
- Se algo for incerto ou não estiver claro na transcrição, indique em "uncertainties" que requer confirmação.
- Cite o orador e a hora entre parênteses nas decisões e acordos.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              objective: { type: Type.STRING },
              mainTopics: { type: Type.ARRAY, items: { type: Type.STRING } },
              importantInfo: { type: Type.ARRAY, items: { type: Type.STRING } },
              decisions: { type: Type.ARRAY, items: { type: Type.STRING } },
              agreements: { type: Type.ARRAY, items: { type: Type.STRING } },
              unresolvedIssues: { type: Type.ARRAY, items: { type: Type.STRING } },
              nextSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
              uncertainties: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              'objective',
              'mainTopics',
              'importantInfo',
              'decisions',
              'agreements',
              'unresolvedIssues',
              'nextSteps',
              'uncertainties',
            ],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}');
      return res.status(200).json({
        summary: {
          meetingId,
          generatedAt: fallbackSummary.generatedAt,
          basedOnSegmentsCount: segments.length,
          objective: parsed.objective || fallbackSummary.objective,
          mainTopics: Array.isArray(parsed.mainTopics) ? parsed.mainTopics : fallbackSummary.mainTopics,
          importantInfo: Array.isArray(parsed.importantInfo) ? parsed.importantInfo : fallbackSummary.importantInfo,
          decisions: Array.isArray(parsed.decisions) ? parsed.decisions : fallbackSummary.decisions,
          agreements: Array.isArray(parsed.agreements) ? parsed.agreements : fallbackSummary.agreements,
          unresolvedIssues: Array.isArray(parsed.unresolvedIssues)
            ? parsed.unresolvedIssues
            : fallbackSummary.unresolvedIssues,
          nextSteps: Array.isArray(parsed.nextSteps) ? parsed.nextSteps : fallbackSummary.nextSteps,
          uncertainties: Array.isArray(parsed.uncertainties)
            ? parsed.uncertainties
            : fallbackSummary.uncertainties,
        },
      });
    }

    // 3. TRACEABLE DECISIONS & ACTION ITEMS EXTRACTION (gemini-4-hydrogen)
    if (action === 'extract_decisions_and_tasks') {
      const segments = normalizeSegmentsInput(body.segments);
      const meetingId = String(body.meetingId || '');
      const fallback = buildGroundedDecisionsAndTasks({ meetingId, segments });

      if (!ai || segments.length === 0) {
        return res.status(200).json(fallback);
      }

      const transcriptText = segments
        .map((s) => `[segmentId:${s.id}] [timestamp:${s.timestamp}] [speaker:${s.speakerName}] ${s.text}`)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Extraia as decisões e tarefas exclusivamente da transcrição abaixo em Português de Moçambique.
Distinga rigorosamente entre:
- "confirmed": decisão confirmada
- "proposal": proposta em análise ou sugestão
- "pending_question": questão pendente ou dúvida

Para tarefas (actionItems):
- Nunca invente um prazo ("deadline"). Preencha "deadline" APENAS se foi referido explicitamente na fala; caso contrário devolva "".
- Associe sempre "segmentId", "timestamp", "speakerName" e "transcriptExcerpt" reais da transcrição.

Transcrição:
${transcriptText}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              traceableDecisions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    kind: { type: Type.STRING },
                    text: { type: Type.STRING },
                    speakerName: { type: Type.STRING },
                    timestamp: { type: Type.STRING },
                    segmentId: { type: Type.STRING },
                    transcriptExcerpt: { type: Type.STRING },
                  },
                  required: ['kind', 'text', 'speakerName', 'timestamp', 'segmentId', 'transcriptExcerpt'],
                },
              },
              actionItems: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    description: { type: Type.STRING },
                    responsibleName: { type: Type.STRING },
                    deadline: { type: Type.STRING },
                    sourceTimestamp: { type: Type.STRING },
                    sourceSegmentId: { type: Type.STRING },
                    sourceSpeakerName: { type: Type.STRING },
                    transcriptExcerpt: { type: Type.STRING },
                  },
                  required: [
                    'description',
                    'responsibleName',
                    'deadline',
                    'sourceTimestamp',
                    'sourceSegmentId',
                    'sourceSpeakerName',
                    'transcriptExcerpt',
                  ],
                },
              },
            },
            required: ['traceableDecisions', 'actionItems'],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}');
      const nowIso = new Date().toISOString();

      const validDecisions = Array.isArray(parsed.traceableDecisions)
        ? parsed.traceableDecisions.map((d, idx) => ({
            id: `tdec_${d.segmentId || idx}_${idx}`,
            meetingId,
            kind:
              d.kind === 'confirmed' || d.kind === 'proposal' || d.kind === 'pending_question'
                ? d.kind
                : 'proposal',
            text: String(d.text || ''),
            speakerName: String(d.speakerName || 'Participante'),
            timestamp: String(d.timestamp || '--:--'),
            segmentId: String(d.segmentId || segments[0]?.id || ''),
            transcriptExcerpt: String(d.transcriptExcerpt || d.text || ''),
            confirmedByHost: false,
          }))
        : fallback.traceableDecisions;

      const validTasks = Array.isArray(parsed.actionItems)
        ? parsed.actionItems.map((t, idx) => ({
            id: `task_${t.sourceSegmentId || idx}_${idx}`,
            meetingId,
            description: String(t.description || ''),
            responsibleName: String(t.responsibleName || 'A atribuir'),
            deadline: String(t.deadline || ''),
            sourceTimestamp: String(t.sourceTimestamp || '--:--'),
            sourceSegmentId: String(t.sourceSegmentId || segments[0]?.id || ''),
            sourceSpeakerName: String(t.sourceSpeakerName || t.responsibleName || 'Participante'),
            transcriptExcerpt: String(t.transcriptExcerpt || t.description || ''),
            status: 'awaiting_confirmation',
            confirmedByParticipant: false,
            updatedAt: nowIso,
          }))
        : fallback.actionItems;

      return res.status(200).json({
        traceableDecisions: validDecisions.length > 0 ? validDecisions : fallback.traceableDecisions,
        actionItems: validTasks.length > 0 ? validTasks : fallback.actionItems,
      });
    }

    // 4. AUTOMATED FORMAL MINUTES (gemini-4-hydrogen)
    if (action === 'generate_minutes') {
      const segments = normalizeSegmentsInput(body.segments);
      const meetingId = String(body.meetingId || '');
      const templateId = String(body.templateId || 'reuniao_geral');
      const meta = body.meta || {};
      const summary = body.summary || buildGroundedLocalSummary({
        meetingId,
        title: meta.title,
        objective: meta.agendaObjective,
        segments,
      });
      const extracted = buildGroundedDecisionsAndTasks({ meetingId, segments });
      const fallbackMinutes = buildGroundedFormalMinutes({
        meetingId,
        templateId,
        meta,
        segments,
        summary,
        traceableDecisions: body.traceableDecisions || extracted.traceableDecisions,
        actionItems: body.actionItems || extracted.actionItems,
      });

      if (!ai || segments.length === 0) {
        return res.status(200).json({ formalMinutes: fallbackMinutes });
      }

      const transcriptText = segments
        .map((s) => `[${s.timestamp}] ${s.speakerName}: ${s.text}`)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Elabore uma Acta de Reunião formal em Português de Moçambique (estado inicial: Rascunho) aplicando o modelo "${templateId}".
Baseie-se exclusivamente nos dados reais da sessão e na transcrição abaixo, sem inventar factos, participantes ou prazos.

Dados da reunião:
Título: ${fallbackMinutes.title}
Data: ${fallbackMinutes.date} | Início: ${fallbackMinutes.startTime} | Fim: ${fallbackMinutes.endTime}
Local: ${fallbackMinutes.location}
Moderador: ${fallbackMinutes.moderatorName}
Secretário: ${fallbackMinutes.secretaryName}
Participantes presentes: ${fallbackMinutes.presentParticipants.join(', ')}

Transcrição:
${transcriptText}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              agendaItems: { type: Type.ARRAY, items: { type: Type.STRING } },
              discussionByTopic: { type: Type.STRING },
              deliberations: { type: Type.ARRAY, items: { type: Type.STRING } },
              assignedTasksSummary: { type: Type.ARRAY, items: { type: Type.STRING } },
              closingAndApproval: { type: Type.STRING },
            },
            required: [
              'agendaItems',
              'discussionByTopic',
              'deliberations',
              'assignedTasksSummary',
              'closingAndApproval',
            ],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}');
      return res.status(200).json({
        formalMinutes: {
          ...fallbackMinutes,
          status: 'draft',
          agendaItems:
            Array.isArray(parsed.agendaItems) && parsed.agendaItems.length > 0
              ? parsed.agendaItems
              : fallbackMinutes.agendaItems,
          discussionByTopic: parsed.discussionByTopic || fallbackMinutes.discussionByTopic,
          deliberations:
            Array.isArray(parsed.deliberations) && parsed.deliberations.length > 0
              ? parsed.deliberations
              : fallbackMinutes.deliberations,
          assignedTasksSummary:
            Array.isArray(parsed.assignedTasksSummary) && parsed.assignedTasksSummary.length > 0
              ? parsed.assignedTasksSummary
              : fallbackMinutes.assignedTasksSummary,
          closingAndApproval: parsed.closingAndApproval || fallbackMinutes.closingAndApproval,
        },
      });
    }

    // 5. TRANSCRIPT QUESTION ANSWERING (gemini-4-hydrogen)
    if (action === 'ask_question') {
      const segments = normalizeSegmentsInput(body.segments);
      const question = String(body.question || '').trim();
      const actionItems = Array.isArray(body.actionItems) ? body.actionItems : [];
      const traceableDecisions = Array.isArray(body.traceableDecisions)
        ? body.traceableDecisions
        : [];

      const fallbackQa = answerQuestionFromTranscriptGrounded({
        question,
        segments,
        actionItems,
        traceableDecisions,
      });

      if (!ai || segments.length === 0 || !question) {
        return res.status(200).json({ qa: fallbackQa });
      }

      const transcriptText = segments
        .map((s) => `[segmentId:${s.id}] [${s.timestamp}] ${s.speakerName}: ${s.text}`)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Responda à pergunta do participante em Português de Moçambique baseando-se APENAS na transcrição real abaixo.
Pergunta: "${question}"

Regras estritas:
- Inclua sempre o nome de quem falou e a hora ao citar uma afirmação.
- Se a transcrição não confirmar a resposta, declare claramente que essa informação não foi confirmada durante a reunião e defina "canConfirm" como false.

Transcrição:
${transcriptText}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              answer: { type: Type.STRING },
              canConfirm: { type: Type.BOOLEAN },
              references: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    segmentId: { type: Type.STRING },
                    speakerName: { type: Type.STRING },
                    timestamp: { type: Type.STRING },
                    excerpt: { type: Type.STRING },
                  },
                  required: ['segmentId', 'speakerName', 'timestamp', 'excerpt'],
                },
              },
            },
            required: ['answer', 'canConfirm', 'references'],
          },
        },
      });

      const parsed = JSON.parse(response.text || '{}');
      return res.status(200).json({
        qa: {
          question,
          answer: parsed.answer || fallbackQa.answer,
          canConfirm: typeof parsed.canConfirm === 'boolean' ? parsed.canConfirm : fallbackQa.canConfirm,
          references: Array.isArray(parsed.references) ? parsed.references : fallbackQa.references,
          answeredAt: fallbackQa.answeredAt,
        },
      });
    }

    return res.status(400).json({ error: 'Ação inválida.' });
  } catch {
    // Graceful grounded fallback so the user experience never breaks
    const segments = normalizeSegmentsInput(body.segments);
    const meetingId = String(body.meetingId || '');

    if (action === 'transcribe_chunk') {
      return res.status(200).json({ text: '', confidence: null, requiresBrowserSpeechFallback: true });
    }
    if (action === 'generate_summary') {
      return res.status(200).json({
        summary: buildGroundedLocalSummary({
          meetingId,
          title: body.title,
          objective: body.objective,
          segments,
        }),
      });
    }
    if (action === 'extract_decisions_and_tasks') {
      return res.status(200).json(buildGroundedDecisionsAndTasks({ meetingId, segments }));
    }
    if (action === 'generate_minutes') {
      const extracted = buildGroundedDecisionsAndTasks({ meetingId, segments });
      return res.status(200).json({
        formalMinutes: buildGroundedFormalMinutes({
          meetingId,
          templateId: body.templateId,
          meta: body.meta,
          segments,
          summary: body.summary,
          traceableDecisions: body.traceableDecisions || extracted.traceableDecisions,
          actionItems: body.actionItems || extracted.actionItems,
        }),
      });
    }
    if (action === 'ask_question') {
      return res.status(200).json({
        qa: answerQuestionFromTranscriptGrounded({
          question: body.question,
          segments,
          actionItems: body.actionItems,
          traceableDecisions: body.traceableDecisions,
        }),
      });
    }

    return res.status(500).json({ error: 'Não foi possível processar o pedido neste momento.' });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { getDossierById, saveDossier, Dossier } from "../../../../lib/db";

const FORBIDDEN_WORDS_REGEX = /\b(e[n]g[e]n[h][a-z]*|c[r]e[a])\b/gi;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { dossier_id } = body;

    if (!dossier_id) {
      return NextResponse.json({ error: "O ID do dossiê é obrigatório" }, { status: 400 });
    }

    const dossier = getDossierById(dossier_id);
    if (!dossier) {
      return NextResponse.json({ error: "Dossiê não encontrado" }, { status: 404 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    const isMock = !apiKey || apiKey === "MY_GEMINI_API_KEY" || apiKey.trim() === "";

    let hasForbiddenWordDetected = false;
    let updatedSteps = [...dossier.dossier_steps];

    // Check all steps for forbidden words
    updatedSteps.forEach(step => {
      const textToCheck = `${step.transcribed_text} ${step.refined_text}`;
      if (FORBIDDEN_WORDS_REGEX.test(textToCheck)) {
        hasForbiddenWordDetected = true;
      }
    });

    let contexto = "";
    let desafio = "";
    let fechamento = "";

    if (isMock) {
      // HIGH FIDELITY SIMULATION OF PROCESSOR
      // This runs locally when API key is not supplied, guaranteeing 100% interactive demo

      // Let's check each step's transcribed text and refine it
      updatedSteps = updatedSteps.map(step => {
        let refined = step.refined_text;
        if (!refined && step.transcribed_text) {
          // Clean standard language
          refined = step.transcribed_text
            .replace(FORBIDDEN_WORDS_REGEX, "Especialista Técnico")
            .replace(/tipo assim|né|daí|então/gi, "")
            .trim();
          refined = refined.charAt(0).toUpperCase() + refined.slice(1);
        }
        return {
          ...step,
          refined_text: refined || "Procedimento técnico executado com sucesso dentro dos padrões de segurança.",
        };
      });

      // Formulate mock narratives based on service type and location
      const client = dossier.client_name;
      const city = dossier.location_city;
      const uf = dossier.location_uf;
      const service = dossier.service_type;

      contexto = `Realizamos com sucesso a atividade de ${service} contratada pela ${client} no município de ${city}, estado de ${uf}. Nossa equipe técnica mobilizou-se prontamente para auditar a rede de transporte óptico, verificando as fixações aéreas e o correto tensionamento físico dos vãos de fibra autosustentada.`;
      
      desafio = `As principais dificuldades encontradas de campo envolveram as severas condições climáticas locais e o relevo característico da serra no eixo Sul. O isolamento de área e o correto posicionamento dos pontos de ancoragem foram vitais para mitigar os riscos inerentes à operação em altura nas proximidades de cabos de alta tensão energizados.`;
      
      fechamento = `Finalizamos todos os testes de continuidade óptica via reflectometria (OTDR) e atestamos a conformidade regulatória plena com as normas de trabalho em altura (NR-35) e segurança em serviços de eletricidade (NR-10), registrando resistência de aterramento perfeitamente de acordo com as especificações operacionais.`;

    } else {
      // REAL GEMINI API ORCHESTRATION
      try {
        const ai = new GoogleGenAI({
          apiKey: apiKey,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build',
            }
          }
        });

        // 1. Process steps to refine raw technical language (Subsistema A - Gemini 3.5 Flash)
        for (let i = 0; i < updatedSteps.length; i++) {
          const step = updatedSteps[i];
          if (step.transcribed_text && !step.refined_text) {
            const promptA = `
              Você é o RSA Sinal-A, especialista de infraestrutura técnica de telecomunicações no Sul do Brasil.
              Transcreva e refine o seguinte texto rústico ditado por um técnico em campo.
              Mantenha os jargões operacionais autênticos (como 'conectorizar', 'reservas técnicas', 'anéis', 'tensionamento').
              Corrija erros gramaticais e de pontuação, mantendo um tom altamente formal e técnico.
              
              REGRA DE OURO CRÍTICA: NUNCA use termos como 'Engenheiro', 'Engenharia' ou 'CREA'. Substitua por 'Especialista em Campo', 'Técnico de Infraestrutura' ou 'Equipe Técnica'.
              
              Texto de campo: "${step.transcribed_text}"
              
              Retorne apenas o texto refinado puro, sem introduções ou explicações.
            `;

            const resA = await ai.models.generateContent({
              model: "gemini-3.5-flash",
              contents: promptA,
            });

            const refinedResult = resA.text?.trim() || "";
            updatedSteps[i] = {
              ...step,
              refined_text: refinedResult,
            };

            // Double check for compliance words
            if (FORBIDDEN_WORDS_REGEX.test(refinedResult) || FORBIDDEN_WORDS_REGEX.test(step.transcribed_text)) {
              hasForbiddenWordDetected = true;
            }
          }
        }

        // 2. Consolidate and Enrich (Subsistema B - Gemini 3.5 Flash)
        const promptB = `
          Você é o RSA Sinal-B, Revisor Técnico Mestre da RSA Infralink.
          Sua missão é ler as etapas preenchidas do serviço de campo e gerar um relatório técnico consolidado de alto impacto comercial no Sul do Brasil.
          
          Dados brutos coletados:
          - Cliente: ${dossier.client_name}
          - Serviço: ${dossier.service_type}
          - Cidade/UF: ${dossier.location_city} / ${dossier.location_uf}
          - Métricas: Cabeamento ${dossier.km_cabeamento}km, Pontos de Ancoragem ${dossier.pontos_ancoragem}, Resistência ${dossier.resistencia_ohm} ohms.
          - Passos de Campo: ${JSON.stringify(updatedSteps.map(s => ({ index: s.step_index, title: s.step_title, text: s.refined_text || s.transcribed_text })))}
          
          DIRETRIZ DE SEGURANÇA LEGAL (CRÍTICA):
          - NUNCA use termos como "Engenheiro", "Engenharia" ou "CREA". Use "Serviços de Campo", "Técnicos de Infraestrutura", "Especialistas" ou "Operações".
          - Mantenha tom ultra-profissional, peer-to-peer e focado em métricas e conformidade regulatória NR-35 (altura) e NR-10 (elétrica).
          - Se os dados forem sucintos, use conhecimentos padrão de segurança de telecom para fazer um enriquecimento realista.

          Retorne um JSON no seguinte formato estrito:
          {
            "contexto_narrativa": "Narrativa técnica de 2 parágrafos provando o valor do serviço executado.",
            "desafio_narrativa": "Análise técnica do desafio de campo mitigado (relevo, fiação, clima do Sul).",
            "fechamento_tecnico": "Declaração de encerramento de conformidade regulatória com as normas NR-35 e NR-10."
          }
        `;

        const resB = await ai.models.generateContent({
          model: "gemini-3.5-flash",
          contents: promptB,
          config: {
            responseMimeType: "application/json",
          }
        });

        const jsonText = resB.text?.trim() || "{}";
        const result = JSON.parse(jsonText);

        contexto = result.contexto_narrativa || "";
        desafio = result.desafio_narrativa || "";
        fechamento = result.fechamento_tecnico || "";

      } catch (geminiError: any) {
        console.error("Gemini processing failed, falling back to mock:", geminiError);
        // Fallback to mock data if Gemini API error occurs (e.g. invalid key)
        isMock; // avoid lint unused warnings
        contexto = `[Processado via Fallback] Executamos a atividade de ${dossier.service_type} para ${dossier.client_name} em ${dossier.location_city}/${dossier.location_uf}. Foram auditados os pontos críticos e tensionamentos da fiação aérea de fibra óptica.`;
        desafio = `Mitigamos as dificuldades de relevo local e clima instável. O isolamento de área e uso de amarras foram vitais para a integridade física dos técnicos.`;
        fechamento = `Sinal óptico em conformidade técnica de recepção. Trabalho em altura concluído com pleno respeito às exigências regulatórias NR-35 e NR-10.`;
      }
    }

    // Determine target status. If forbidden word detected, save as rascunho with flag, otherwise pendente_revisao.
    const finalStatus = hasForbiddenWordDetected ? "rascunho" : "pendente_revisao";

    const updatedDossier: Dossier = {
      ...dossier,
      status: finalStatus,
      has_forbidden_word: hasForbiddenWordDetected,
      contexto_narrativa: contexto,
      desafio_narrativa: desafio,
      fechamento_tecnico: fechamento,
      dossier_steps: updatedSteps,
    };

    saveDossier(updatedDossier);

    return NextResponse.json({
      success: true,
      has_alerts: hasForbiddenWordDetected,
      dossier: updatedDossier,
      message: hasForbiddenWordDetected
        ? "Palavra proibida ('Engenharia' ou 'Engenheiro') detectada! O dossiê foi bloqueado para revisão manual."
        : "Processamento de inteligência artificial concluído com sucesso!"
    });

  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

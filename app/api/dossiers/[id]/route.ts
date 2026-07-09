import { NextRequest, NextResponse } from "next/server";
import { getDossierById, saveDossier, deleteDossier, Dossier } from "../../../../lib/db";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const dossier = getDossierById(id);
    if (!dossier) {
      return NextResponse.json({ error: "Dossiê não encontrado" }, { status: 404 });
    }
    return NextResponse.json({ dossier });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const dossier = getDossierById(id);
    if (!dossier) {
      return NextResponse.json({ error: "Dossiê não encontrado" }, { status: 404 });
    }

    const body = await req.json();
    const {
      client_name,
      service_type,
      location_city,
      location_uf,
      km_cabeamento,
      pontos_ancoragem,
      resistencia_ohm,
      status,
      nr35_atestada,
      nr10_atestada,
      contexto_narrativa,
      desafio_narrativa,
      fechamento_tecnico,
      dossier_steps,
      data_inicio,
      data_fim,
      dias_execucao,
    } = body;

    // Region restriction
    if (location_uf && !['RS', 'SC', 'PR'].includes(location_uf)) {
      return NextResponse.json({ error: "Operação restrita ao eixo Sul (RS, SC, PR)" }, { status: 400 });
    }

    // Checking for forbidden words inside any text being submitted (Compliance Guard - Decisão 1-B)
    const FORBIDDEN_WORDS_REGEX = /\b(e[n]g[e]n[h][a-z]*)\b/gi;
    let hasForbidden = false;

    const checkText = (text: string) => {
      if (!text) return;
      if (FORBIDDEN_WORDS_REGEX.test(text)) {
        hasForbidden = true;
      }
    };

    checkText(client_name);
    checkText(location_city);
    checkText(contexto_narrativa);
    checkText(desafio_narrativa);
    checkText(fechamento_tecnico);

    if (dossier_steps && Array.isArray(dossier_steps)) {
      dossier_steps.forEach((step: any) => {
        checkText(step.transcribed_text);
        checkText(step.refined_text);
        checkText(step.local_especifico);
      });
    }

    const updatedDossier: Dossier = {
      ...dossier,
      client_name: client_name !== undefined ? client_name : dossier.client_name,
      service_type: service_type !== undefined ? service_type : dossier.service_type,
      location_city: location_city !== undefined ? location_city : dossier.location_city,
      location_uf: location_uf !== undefined ? location_uf : dossier.location_uf,
      km_cabeamento: km_cabeamento !== undefined ? Number(km_cabeamento) : dossier.km_cabeamento,
      pontos_ancoragem: pontos_ancoragem !== undefined ? Number(pontos_ancoragem) : dossier.pontos_ancoragem,
      resistencia_ohm: resistencia_ohm !== undefined ? Number(resistencia_ohm) : dossier.resistencia_ohm,
      status: status !== undefined ? status : dossier.status,
      nr35_atestada: nr35_atestada !== undefined ? Boolean(nr35_atestada) : dossier.nr35_atestada,
      nr10_atestada: nr10_atestada !== undefined ? Boolean(nr10_atestada) : dossier.nr10_atestada,
      contexto_narrativa: contexto_narrativa !== undefined ? contexto_narrativa : dossier.contexto_narrativa,
      desafio_narrativa: desafio_narrativa !== undefined ? desafio_narrativa : dossier.desafio_narrativa,
      fechamento_tecnico: fechamento_tecnico !== undefined ? fechamento_tecnico : dossier.fechamento_tecnico,
      has_forbidden_word: hasForbidden || dossier.has_forbidden_word,
      dossier_steps: dossier_steps !== undefined ? dossier_steps : dossier.dossier_steps,
      data_inicio: data_inicio !== undefined ? data_inicio : dossier.data_inicio,
      data_fim: data_fim !== undefined ? data_fim : dossier.data_fim,
      dias_execucao: dias_execucao !== undefined ? (dias_execucao === "" ? undefined : Number(dias_execucao)) : dossier.dias_execucao,
    };

    // Rule of Gold: if supervisor edits and clears out all banned words, we can reset has_forbidden_word
    if (status === 'publicado' || status === 'pendente_revisao') {
      // Re-run standard clean check
      let stillHasForbidden = false;
      const cleanCheck = (text: string) => {
        if (!text) return;
        if (FORBIDDEN_WORDS_REGEX.test(text)) {
          stillHasForbidden = true;
        }
      };
      cleanCheck(updatedDossier.client_name);
      cleanCheck(updatedDossier.location_city);
      cleanCheck(updatedDossier.contexto_narrativa);
      cleanCheck(updatedDossier.desafio_narrativa);
      cleanCheck(updatedDossier.fechamento_tecnico);
      updatedDossier.dossier_steps.forEach(s => {
        cleanCheck(s.transcribed_text);
        cleanCheck(s.refined_text);
      });
      updatedDossier.has_forbidden_word = stillHasForbidden;

      // If we still have a forbidden word and they tried to publish, suspend and keep as rascunho / pendente_revisao
      if (stillHasForbidden && status === 'publicado') {
        updatedDossier.status = 'pendente_revisao';
        return NextResponse.json({
          error: "Publicação suspensa: Palavras proibidas ('engenheiro' / 'engenharia') ainda detectadas no relatório. Revise o dossiê antes de publicar.",
          dossier: updatedDossier
        }, { status: 400 });
      }
    }

    saveDossier(updatedDossier);
    return NextResponse.json({ dossier: updatedDossier });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const deleted = deleteDossier(id);
    if (!deleted) {
      return NextResponse.json({ error: "Dossiê não encontrado" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

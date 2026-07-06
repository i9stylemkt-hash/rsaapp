import { NextRequest, NextResponse } from "next/server";
import { readDatabase, saveDossier, STEP_TITLES, Dossier } from "../../../lib/db";

export async function GET(req: NextRequest) {
  try {
    const dossiers = readDatabase();
    return NextResponse.json({ dossiers });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { client_name, service_type, location_city, location_uf, km_cabeamento, pontos_ancoragem, resistencia_ohm } = body;

    if (!client_name || !service_type || !location_city || !location_uf) {
      return NextResponse.json({ error: "Campos obrigatórios ausentes" }, { status: 400 });
    }

    // Validate region constraint
    const ufs = ['RS', 'SC', 'PR'];
    if (!ufs.includes(location_uf)) {
      return NextResponse.json({ error: "Operação restrita ao eixo Sul (RS, SC, PR)" }, { status: 400 });
    }

    const newId = crypto.randomUUID();
    const newDossier: Dossier = {
      id: newId,
      client_name,
      service_type,
      location_city,
      location_uf,
      km_cabeamento: Number(km_cabeamento || 0),
      pontos_ancoragem: Number(pontos_ancoragem || 0),
      resistencia_ohm: Number(resistencia_ohm || 0),
      status: 'rascunho',
      has_forbidden_word: false,
      nr35_atestada: false,
      nr10_atestada: false,
      contexto_narrativa: "",
      desafio_narrativa: "",
      fechamento_tecnico: "",
      created_at: new Date().toISOString(),
      dossier_steps: STEP_TITLES.map((title, idx) => ({
        id: `${newId}-step-${idx + 1}`,
        dossier_id: newId,
        step_index: idx + 1,
        step_title: title,
        transcribed_text: "",
        refined_text: "",
        status_ok: true,
        created_at: new Date().toISOString(),
      })),
    };

    saveDossier(newDossier);
    return NextResponse.json({ dossier: newDossier }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

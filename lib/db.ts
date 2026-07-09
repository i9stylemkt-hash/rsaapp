import fs from 'fs';
import path from 'path';

export interface DossierStep {
  id: string;
  dossier_id: string;
  step_index: number;
  step_title: string;
  raw_audio_url?: string;
  audio_duration?: number; // seconds
  transcribed_text: string;
  refined_text: string;
  image_url?: string;
  status_ok: boolean;
  created_at: string;
  local_especifico?: string;
}

export interface Dossier {
  id: string;
  client_name: string;
  service_type: 'Vistoria Técnica' | 'Manutenção Preventiva' | 'Manutenção Corretiva' | 'Instalação e Ativação';
  location_city: string;
  location_uf: 'RS' | 'SC' | 'PR';
  km_cabeamento: number;
  pontos_ancoragem: number;
  resistencia_ohm: number;
  status: 'rascunho' | 'pendente_revisao' | 'publicado';
  has_forbidden_word: boolean;
  nr35_atestada: boolean;
  nr10_atestada: boolean;
  contexto_narrativa: string;
  desafio_narrativa: string;
  fechamento_tecnico: string;
  created_at: string;
  dossier_steps: DossierStep[];
  data_inicio?: string;
  data_fim?: string;
  dias_execucao?: number;
}

const DB_PATH = path.join(process.cwd(), 'dossiers_db.json');

// Standard titles for the 6 vertical steps of the field work
export const STEP_TITLES = [
  "Capa e Metadados do Serviço",
  "Inspeção e Alinhamento de Estrutura",
  "Instalação Física e Emendas de Fibra",
  "Sinalização e Proteções Coletivas",
  "Medições de Sinal e Ensaios de Aterramento",
  "Fechamento Técnico e Entrega de Campo"
];

function getInitialSeedData(): Dossier[] {
  return [
    {
      id: "d18f5049-35c9-4cf8-9a94-4d2d6f22bc8c",
      client_name: "ISP Sul Conect",
      service_type: "Vistoria Técnica",
      location_city: "Caxias do Sul",
      location_uf: "RS",
      km_cabeamento: 12.0,
      pontos_ancoragem: 8,
      resistencia_ohm: 2.4,
      status: "publicado",
      has_forbidden_word: false,
      nr35_atestada: true,
      nr10_atestada: true,
      contexto_narrativa: "Executamos a vistoria técnica detalhada na rota de transporte óptica estruturada na região serrana de Caxias do Sul. O foco principal consistiu na auditoria física detalhada da infraestrutura aérea compartilhada em postes de concessionária local, avaliando as condições de tensionamento e os pontos críticos de esforço mecânico sobre os cabos autosustentados.",
      desafio_narrativa: "A topografia acidentada e a alta densidade de fiação de outros operadores impuseram sérias dificuldades para garantir o distanciamento normativo de segurança. Nossos especialistas de campo mapearam cada ponto de sustentação para certificar que a ancoragem suporte ventos severos sem comprometer o vão crítico.",
      fechamento_tecnico: "O serviço foi totalmente validado e entregue conforme as diretrizes regulamentares vigentes, ratificando a integridade do traçado de fibra óptica com testes de tração satisfatórios e resistência de aterramento em plenos níveis operacionais.",
      created_at: "2026-07-04T10:00:00Z",
      dossier_steps: [
        {
          id: "step-1-1",
          dossier_id: "d18f5049-35c9-4cf8-9a94-4d2d6f22bc8c",
          step_index: 1,
          step_title: "Capa e Metadados do Serviço",
          transcribed_text: "Iniciando a captação de dados para o dossiê da rota Caxias do Sul. Cadastro do cliente Conect Sul e parametrização das medições gerais de campo.",
          refined_text: "Formalização dos parâmetros comerciais e técnicos iniciais do projeto de vistoria da rota Caxias do Sul.",
          image_url: "https://picsum.photos/seed/telecom1/800/600",
          status_ok: true,
          created_at: "2026-07-04T10:05:00Z"
        },
        {
          id: "step-1-2",
          dossier_id: "d18f5049-35c9-4cf8-9a94-4d2d6f22bc8c",
          step_index: 2,
          step_title: "Inspeção e Alinhamento de Estrutura",
          transcribed_text: "Checado alinhamento mecânico do suporte metálico de fixação e esticadores de passagem no poste 42.",
          refined_text: "Validação mecânica do suporte e verificação de fadiga nos esticadores de polímero termoplástico.",
          image_url: "https://picsum.photos/seed/telecom2/800/600",
          status_ok: true,
          created_at: "2026-07-04T10:15:00Z"
        },
        {
          id: "step-1-3",
          dossier_id: "d18f5049-35c9-4cf8-9a94-4d2d6f22bc8c",
          step_index: 3,
          step_title: "Instalação Física e Emendas de Fibra",
          transcribed_text: "Fusão executada na caixa de emenda aérea. A atenuação média nas emendas ficou em 0.02 dB, excelente padrão para backbone.",
          refined_text: "Procedimento de fusão óptica com máquina de alinhamento pelo núcleo. Selamento da caixa de emenda garantido contra intempéries.",
          image_url: "https://picsum.photos/seed/telecom3/800/600",
          status_ok: true,
          created_at: "2026-07-04T10:30:00Z"
        },
        {
          id: "step-1-4",
          dossier_id: "d18f5049-35c9-4cf8-9a94-4d2d6f22bc8c",
          step_index: 4,
          step_title: "Sinalização e Proteções Coletivas",
          transcribed_text: "Sinalização do tráfego urbano ativa usando cones de segurança reflexivos e fita delimitadora. Todos os EPIs e EPCs de altura checados na torre.",
          refined_text: "Implantação de isolamento de área e demarcação de tráfego temporário para segurança coletiva do técnico de campo.",
          image_url: "https://picsum.photos/seed/telecom4/800/600",
          status_ok: true,
          created_at: "2026-07-04T10:45:00Z"
        },
        {
          id: "step-1-5",
          dossier_id: "d18f5049-35c9-4cf8-9a94-4d2d6f22bc8c",
          step_index: 5,
          step_title: "Medições de Sinal e Ensaios de Aterramento",
          transcribed_text: "Realizado o ensaio de aterramento da caixa com terrômetro digital de alta precisão. A resistência de aterramento final ficou em 2.4 ohms.",
          refined_text: "Medição de continuidade elétrica e atenuação de reflexão óptica via OTDR, atestando níveis de impedância seguros.",
          image_url: "https://picsum.photos/seed/telecom5/800/600",
          status_ok: true,
          created_at: "2026-07-04T11:00:00Z"
        },
        {
          id: "step-1-6",
          dossier_id: "d18f5049-35c9-4cf8-9a94-4d2d6f22bc8c",
          step_index: 6,
          step_title: "Fechamento Técnico e Entrega de Campo",
          transcribed_text: "Organização final da área, limpeza técnica de resíduos de cabo de fibra e assinatura digital do relatório de campo.",
          refined_text: "Varredura de resíduos, tencionamento certificado dos cabos e aprovação técnica dos entregáveis.",
          image_url: "https://picsum.photos/seed/telecom6/800/600",
          status_ok: true,
          created_at: "2026-07-04T11:15:00Z"
        }
      ]
    },
    {
      id: "b5c1a84f-cc8a-4d43-9829-45e3860bb4a9",
      client_name: "Oeste Catarinense Fibra",
      service_type: "Manutenção Preventiva",
      location_city: "Chapecó",
      location_uf: "SC",
      km_cabeamento: 8.5,
      pontos_ancoragem: 4,
      resistencia_ohm: 3.8,
      status: "pendente_revisao",
      has_forbidden_word: true, // Alerta aceso devido ao termo "engenheiro" no audio!
      nr35_atestada: true,
      nr10_atestada: false,
      contexto_narrativa: "Procedemos à inspeção das caixas de distribuição óptica (CDO) instaladas em Chapecó. O objetivo foi assegurar a integridade do circuito óptico e certificar que as estruturas de suporte físico mantêm isolação satisfatória.",
      desafio_narrativa: "Identificamos fadiga precoce em uma das ferragens de suspensão no poste principal. Nossos especialistas procederam à substituição preventiva dos componentes desgastados, mitigando o risco de colapso de cabos em vias arteriais de fluxo intenso.",
      fechamento_tecnico: "[Pendente de correção de compliance jurídica - Termo Proibido 'Engenheiro' detectado nos áudios brutos de campo]",
      created_at: "2026-07-05T14:30:00Z",
      dossier_steps: [
        {
          id: "step-2-1",
          dossier_id: "b5c1a84f-cc8a-4d43-9829-45e3860bb4a9",
          step_index: 1,
          step_title: "Capa e Metadados do Serviço",
          transcribed_text: "Ordem de manutenção preventiva em Chapecó. Todo o checklist inicial foi ativado pelo técnico de infraestrutura técnica de telecomunicações.",
          refined_text: "Cadastramento dos metadados iniciais da manutenção preventiva de Chapecó.",
          image_url: "https://picsum.photos/seed/chapeco1/800/600",
          status_ok: true,
          created_at: "2026-07-05T14:35:00Z"
        },
        {
          id: "step-2-2",
          dossier_id: "b5c1a84f-cc8a-4d43-9829-45e3860bb4a9",
          step_index: 2,
          step_title: "Inspeção e Alinhamento de Estrutura",
          transcribed_text: "Encontramos fiação frouxa e uma das fixações danificadas. O engenheiro da concessionária indicou o ajuste imediato no anel de sustentação.",
          refined_text: "Ajuste e re-tensionamento do cabeamento frouxo no poste principal conforme as especificações de uso compartilhado.",
          image_url: "https://picsum.photos/seed/chapeco2/800/600",
          status_ok: true,
          created_at: "2026-07-05T14:45:00Z"
        },
        {
          id: "step-2-3",
          dossier_id: "b5c1a84f-cc8a-4d43-9829-45e3860bb4a9",
          step_index: 3,
          step_title: "Instalação Física e Emendas de Fibra",
          transcribed_text: "Re-acomodação das sobras técnicas de fibra (reservas técnicas tipo 'raquete') organizadas de forma limpa.",
          refined_text: "Organização e fixação da reserva técnica aérea de fibra óptica tipo espiral.",
          image_url: "https://picsum.photos/seed/chapeco3/800/600",
          status_ok: true,
          created_at: "2026-07-05T15:00:00Z"
        },
        {
          id: "step-2-4",
          dossier_id: "b5c1a84f-cc8a-4d43-9829-45e3860bb4a9",
          step_index: 4,
          step_title: "Sinalização e Proteções Coletivas",
          transcribed_text: "Isolamento realizado no poste 15 com cones sinalizadores e fitas de advertência de perigo para garantir integridade física dos pedestres.",
          refined_text: "Bloqueio e sinalização de calçada com placas de advertência padrão para segurança das operações técnicas.",
          image_url: "https://picsum.photos/seed/chapeco4/800/600",
          status_ok: true,
          created_at: "2026-07-05T15:15:00Z"
        },
        {
          id: "step-2-5",
          dossier_id: "b5c1a84f-cc8a-4d43-9829-45e3860bb4a9",
          step_index: 5,
          step_title: "Medições de Sinal e Ensaios de Aterramento",
          transcribed_text: "Iniciamos a medição de reflexão de sinal. O sinal de potência óptica de saída está excelente, sem atenuações abruptas no traçado vistoriado.",
          refined_text: "Refletometria óptica no domínio do tempo (OTDR) realizada, indicando atenuações perfeitamente de acordo com as especificações.",
          image_url: "https://picsum.photos/seed/chapeco5/800/600",
          status_ok: true,
          created_at: "2026-07-05T15:30:00Z"
        },
        {
          id: "step-2-6",
          dossier_id: "b5c1a84f-cc8a-4d43-9829-45e3860bb4a9",
          step_index: 6,
          step_title: "Fechamento Técnico e Entrega de Campo",
          transcribed_text: "O engenheiro de campo recomendou a liberação da rota preventiva de Chapecó com status OK após reajustes das caixas de derivação.",
          refined_text: "Selo de conformidade técnica emitido após testes bem sucedidos de reajuste nas estruturas de derivação óptica.",
          image_url: "https://picsum.photos/seed/chapeco6/800/600",
          status_ok: true,
          created_at: "2026-07-05T15:45:00Z"
        }
      ]
    },
    {
      id: "77a113db-6d9b-4b25-b00d-f2e4b00ca36e",
      client_name: "Paraná Link Fibra",
      service_type: "Instalação e Ativação",
      location_city: "Cascavel",
      location_uf: "PR",
      km_cabeamento: 5.2,
      pontos_ancoragem: 12,
      resistencia_ohm: 1.8,
      status: "rascunho",
      has_forbidden_word: false,
      nr35_atestada: false,
      nr10_atestada: false,
      contexto_narrativa: "",
      desafio_narrativa: "",
      fechamento_tecnico: "",
      created_at: "2026-07-06T09:00:00Z",
      dossier_steps: []
    }
  ];
}

export function readDatabase(): Dossier[] {
  try {
    if (!fs.existsSync(DB_PATH)) {
      const data = getInitialSeedData();
      fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), 'utf-8');
      return data;
    }
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    return JSON.parse(raw);
  } catch (error) {
    console.error("Error reading dossier database:", error);
    return getInitialSeedData();
  }
}

export function writeDatabase(data: Dossier[]): void {
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), 'utf-8');
  } catch (error) {
    console.error("Error writing dossier database:", error);
  }
}

export function getDossierById(id: string): Dossier | undefined {
  const db = readDatabase();
  return db.find(d => d.id === id);
}

export function saveDossier(dossier: Dossier): void {
  const db = readDatabase();
  const idx = db.findIndex(d => d.id === dossier.id);
  if (idx > -1) {
    db[idx] = dossier;
  } else {
    db.push(dossier);
  }
  writeDatabase(db);
}

export function deleteDossier(id: string): boolean {
  const db = readDatabase();
  const initialLen = db.length;
  const filtered = db.filter(d => d.id !== id);
  if (filtered.length < initialLen) {
    writeDatabase(filtered);
    return true;
  }
  return false;
}

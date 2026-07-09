'use client';

import React, { useState, useEffect, useRef, useTransition, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ShieldAlert,
  CheckCircle,
  FileText,
  Smartphone,
  Sliders,
  Eye,
  Check,
  AlertTriangle,
  Upload,
  Mic,
  MicOff,
  Trash,
  ChevronRight,
  ExternalLink,
  Lock,
  ArrowRight,
  Sparkles,
  RefreshCw,
  MapPin,
  Calendar,
  Layers,
  Activity,
  FileCheck,
  CheckSquare,
  HelpCircle,
  Phone,
  Send,
  User,
  LogOut,
  SlidersHorizontal,
  Workflow,
  RotateCw,
  Crop,
  QrCode,
  Download,
  Sun,
  Moon,
  Compass,
  Navigation
} from 'lucide-react';

import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';

import { Dossier, DossierStep } from '../lib/db';

// Hardcoded official WhatsApp link from Master Prompt
const WHATSAPP_CTA = "https://wa.me/5547992780061";

export interface Toast {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info' | 'sync';
  title: string;
  message: string;
  duration?: number;
}

// Memory cache fallback for sandboxed environments where localStorage is blocked
const memoryCache: { [key: string]: string } = {};

const safeGetStorage = (key: string): string | null => {
  try {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(key);
  } catch (err) {
    console.warn("Storage read blocked - using RAM fallback:", err);
    return memoryCache[key] || null;
  }
};

const safeSetStorage = (key: string, value: string): boolean => {
  try {
    if (typeof window === 'undefined') return false;
    localStorage.setItem(key, value);
    return true;
  } catch (err) {
    console.warn("Storage write blocked - using RAM fallback:", err);
    memoryCache[key] = value;
    return false;
  }
};

let toastCounter = 0;

export default function Home() {
  const [activeTab, setActiveTab] = useState<'campo' | 'dubes' | 'cliente'>('campo');
  const [dossiers, setDossiers] = useState<Dossier[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedDossierId, setSelectedDossierId] = useState<string>('');
  
  // Theme state and High-resistance Alerts state (Decision 4-A / Master Prompt)
  const [isLightMode, setIsLightMode] = useState<boolean>(false);
  const [criticalAlerts, setCriticalAlerts] = useState<{ id: string; client: string; value: number; timestamp: string; acknowledged: boolean }[]>([]);

  // Toast notifications state
  const [toasts, setToasts] = useState<Toast[]>([]);

  function removeToast(id: string) {
    setToasts(prev => prev.filter(t => t.id !== id));
  }

  function addToast(type: Toast['type'], title: string, message: string, duration = 4000) {
    toastCounter++;
    const id = `toast-${toastCounter}`;
    setToasts(prev => [...prev, { id, type, title, message, duration }]);
    
    if (duration > 0) {
      setTimeout(() => {
        removeToast(id);
      }, duration);
    }
    return id;
  }

  // Monitor ground resistance values over 10 ohms (Decision 4-A / Push Alerts)
  useEffect(() => {
    if (dossiers.length === 0) return;
    
    dossiers.forEach(d => {
      if (d.resistencia_ohm > 10) {
        setCriticalAlerts(prev => {
          const exists = prev.some(a => a.id === d.id);
          if (!exists) {
            // Trigger automatic supervisor system alert
            addToast(
              'warning',
              '⚠️ Alerta de Aterramento Crítico',
              `Técnico registrou aterramento de ${d.resistencia_ohm}Ω no cliente ${d.client_name} (Máx: 10Ω).`,
              8000
            );
            return [...prev, {
              id: d.id,
              client: d.client_name,
              value: d.resistencia_ohm,
              timestamp: new Date().toLocaleTimeString('pt-BR'),
              acknowledged: false
            }];
          }
          // If value updated to be different, let's keep it updated
          return prev.map(a => a.id === d.id ? { ...a, value: d.resistencia_ohm } : a);
        });
      }
    });
  }, [dossiers]);

  const handleAcknowledgeAlert = (id: string) => {
    setCriticalAlerts(prev => prev.map(a => a.id === id ? { ...a, acknowledged: true } : a));
    addToast('success', 'Alerta Arquivado', 'Ocorrência de risco operacional arquivada pelo supervisor.');
  };

  const handleDownloadPDF = async (d: Dossier) => {
    try {
      addToast('sync', 'Gerando PDF', 'Formatando dossiê regulatório de 6 páginas e compilando metadados...', 4000);

      // Async loader for images to base64
      const loadImageBase64 = (url: string): Promise<string> => {
        return new Promise((resolve, reject) => {
          const img = new Image();
          img.crossOrigin = 'Anonymous';
          img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(img, 0, 0);
              try {
                const dataURL = canvas.toDataURL('image/jpeg', 0.85);
                resolve(dataURL);
              } catch (e) {
                reject(e);
              }
            } else {
              reject(new Error('Canvas context not available'));
            }
          };
          img.onerror = (e) => reject(new Error('Image failed to load'));
          img.src = url;
        });
      };

      // Load all available images in parallel
      const loadedImages = await Promise.all(
        (d.dossier_steps || []).map(async (step) => {
          if (!step.image_url) return { index: step.step_index, base64: null };
          if (step.image_url.startsWith('data:image')) {
            return { index: step.step_index, base64: step.image_url };
          }
          try {
            const base64 = await loadImageBase64(step.image_url);
            return { index: step.step_index, base64 };
          } catch (err) {
            console.warn(`Failed to preload image for step ${step.step_index}:`, err);
            return { index: step.step_index, base64: null };
          }
        })
      );

      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      // Common Page Layout Helper for Pages 2 to 6
      const drawCommonPageTemplate = (pageTitle: string, pageNum: number) => {
        // Full background (Off-white Ink #faf9f5)
        doc.setFillColor(250, 249, 245);
        doc.rect(0, 0, 210, 297, 'F');

        // Header section title
        doc.setFont('Helvetica', 'bold');
        doc.setFontSize(18);
        doc.setTextColor(10, 28, 46); // Navy Profundo
        doc.text(pageTitle, 20, 21);

        doc.setFont('Helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139); // Slate Muted
        doc.text(`DOSSIÊ  •  ${d.client_name.toUpperCase()}`, 190, 16, { align: 'right' });

        // Header divider
        doc.setDrawColor(10, 28, 46);
        doc.setLineWidth(0.6);
        doc.line(20, 24, 190, 24);

        // Footer divider
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.25);
        doc.line(20, 281, 190, 281);

        // Footer Brand Text
        doc.setFont('Helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(148, 163, 184);
        doc.text('RSA INFRALINK  •  INFRAESTRUTURA DIGITAL & FIELD SERVICES  •  SUL BRASIL', 20, 286);
        doc.text(`Página ${pageNum} de 6`, 190, 286, { align: 'right' });
      };

      // PAGE 1: COVER PAGE (CAPA)
      // Solid Navy Profundo Background
      doc.setFillColor(10, 28, 46);
      doc.rect(0, 0, 210, 297, 'F');

      // Decorative Top Tech pattern
      doc.setFillColor(56, 214, 200); // translucent cyan color
      doc.rect(0, 0, 210, 10, 'F');

      // Logo Icon (Centered Tower & Signals)
      doc.setDrawColor(56, 214, 200); // Cyan
      doc.setLineWidth(0.35);
      doc.circle(105, 45, 6, 'S');
      doc.circle(105, 45, 12, 'S');

      // Tower lines (Orange)
      doc.setDrawColor(244, 123, 32); // Orange de Sinal
      doc.setLineWidth(1.1);
      doc.line(105, 47, 105, 68); // central mast
      doc.setLineWidth(0.8);
      doc.line(101, 68, 105, 47); // left leg
      doc.line(109, 68, 105, 47); // right leg
      doc.line(101, 68, 109, 68); // base bar
      doc.line(103, 58, 107, 58); // mid bar

      // Center beacon dot
      doc.setFillColor(244, 123, 32);
      doc.circle(105, 45, 1.4, 'F');

      // Brand Text
      doc.setTextColor(255, 255, 255);
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(26);
      doc.text('RSA', 105, 84, { align: 'center' });
      
      doc.setTextColor(244, 123, 32);
      doc.setFontSize(10);
      doc.text('INFRALINK', 105, 90, { align: 'center' });

      // Title Block
      doc.setTextColor(56, 214, 200);
      doc.setFontSize(10.5);
      doc.setFont('Helvetica', 'bold');
      doc.text('DOCUMENTAÇÃO TÉCNICA E GOVERNANÇA', 25, 142);

      doc.setTextColor(255, 255, 255);
      doc.setFontSize(30);
      doc.text('Dossiê de Serviço', 25, 156);
      doc.setFontSize(14);
      doc.setFont('Helvetica', 'normal');
      doc.setTextColor(148, 163, 184);
      doc.text('Relatório Fotográfico & Laudo de Conformidade', 25, 164);

      // Separator rule
      doc.setDrawColor(255, 255, 255);
      doc.setLineWidth(0.4);
      doc.line(25, 174, 185, 174);

      // Metadata Block
      const dateIn = d.data_inicio || new Date(d.created_at).toLocaleDateString('pt-BR');
      const dateOut = d.data_fim || new Date(d.created_at).toLocaleDateString('pt-BR');

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(148, 163, 184);
      doc.text('CLIENTE:', 25, 188);
      doc.text('SERVIÇO:', 25, 196);
      doc.text('LOCAL:', 25, 204);
      doc.text('PERÍODO:', 25, 212);

      doc.setFont('Helvetica', 'bold');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(9.5);
      doc.text(d.client_name.toUpperCase(), 48, 188);
      doc.text(d.service_type.toUpperCase(), 48, 196);
      doc.text(`${d.location_city.toUpperCase()} / ${d.location_uf}`, 48, 204);
      doc.text(`${dateIn} a ${dateOut}`, 48, 212);

      // Cover Page Footer
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text('TECNOLOGIA DE INFRAESTRUTURA FÍSICA  •  EIXO REGIONAL SUL', 105, 274, { align: 'center' });


      // PAGE 2: CONTEXTO E DESAFIO
      drawCommonPageTemplate('Contexto e desafio', 2);

      // — Contexto subtitle
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(244, 123, 32);
      doc.text('— Contexto', 20, 36);

      // Context Box (dashed boundary)
      doc.setDrawColor(244, 123, 32);
      doc.setFillColor(255, 255, 255);
      doc.setLineWidth(0.25);
      doc.setLineDashPattern([2, 2], 0);
      doc.roundedRect(20, 41, 170, 34, 1.5, 1.5, 'FD');
      doc.setLineDashPattern([], 0);

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 41, 59);
      const ctxText = d.contexto_narrativa || 'Sem descrição contextual configurada.';
      const splitCtx = doc.splitTextToSize(ctxText, 162);
      doc.text(splitCtx, 24, 46.5);

      // — Desafio subtitle
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(244, 123, 32);
      doc.text('— Desafio', 20, 86);

      // Desafio Box (dashed boundary)
      doc.setDrawColor(244, 123, 32);
      doc.setLineDashPattern([2, 2], 0);
      doc.roundedRect(20, 91, 170, 34, 1.5, 1.5, 'FD');
      doc.setLineDashPattern([], 0);

      const dsfText = d.desafio_narrativa || 'Sem detalhamento dos desafios superados em campo.';
      const splitDsf = doc.splitTextToSize(dsfText, 162);
      doc.text(splitDsf, 24, 96.5);

      // — Métricas-chave subtitle
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(244, 123, 32);
      doc.text('— Métricas-chave', 20, 136);

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text('Preencher com os números reais deste serviço. Não utilizar valores de exemplo.', 20, 142);

      // Four dark cards representing real physical metrics
      const xs = [20, 62, 104, 146];
      const cardVals = [
        `${d.km_cabeamento}`,
        `${d.pontos_ancoragem}`,
        `${d.dias_execucao || Math.max(1, Math.ceil(d.km_cabeamento / 3))}`,
        `${d.resistencia_ohm} Ω`
      ];
      const cardLabels = [
        'KM EXECUTADOS',
        'PONTOS VISTORIADOS',
        'DIAS DE EXECUÇÃO',
        'ATERRAMENTO (Ω)'
      ];

      xs.forEach((x, i) => {
        // Dark Navy Card
        doc.setFillColor(10, 28, 46);
        doc.roundedRect(x, 148, 38, 34, 1.5, 1.5, 'F');

        // Main value
        doc.setFont('Helvetica', 'bold');
        doc.setFontSize(20);
        doc.setTextColor(244, 123, 32);
        doc.text(cardVals[i], x + 19, 165, { align: 'center' });

        // Label (cyan)
        doc.setFont('Helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(56, 214, 200);
        doc.text(cardLabels[i], x + 19, 175, { align: 'center' });
      });


      // PAGE 3: PROCESSO EXECUTADO
      drawCommonPageTemplate('Processo executado', 3);

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text('Sequência de execução em campo, adaptável ao tipo de serviço. Cada etapa é registrada e vinculada ao registro fotográfico.', 20, 31);

      // Timeline vertical line
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.6);
      doc.line(26, 40, 26, 255);

      const defaultStepTitles = [
        "Mobilização de equipamento",
        "Execução em campo",
        "Organização / proteção técnica",
        "Sinalização e segurança",
        "Inspeção final",
        "Fechamento e entrega"
      ];

      // Render 6 timeline steps
      for (let i = 1; i <= 6; i++) {
        const stepY = 40 + (i - 1) * 36;
        const currentStep = d.dossier_steps?.find(s => s.step_index === i);

        // Step number circle indicator (Solid Navy)
        doc.setFillColor(10, 28, 46);
        doc.circle(26, stepY, 4, 'F');

        doc.setTextColor(255, 255, 255);
        doc.setFont('Helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.text(`${i}`, 26, stepY + 1.2, { align: 'center' });

        // Step text block
        doc.setFont('Helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(10, 28, 46);
        doc.text(`[${i}. ${defaultStepTitles[i - 1]}]`, 35, stepY + 1.5);

        doc.setFont('Helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(71, 85, 105);

        const textContent = currentStep?.refined_text || currentStep?.transcribed_text || 'Pendente de relato do especialista de campo.';
        const splitText = doc.splitTextToSize(textContent, 150);
        doc.text(splitText, 35, stepY + 6.5);
      }


      // HELPER: Camera icon / placeholder card
      const drawPhotoPlaceholder = (docContext: typeof doc, targetX: number, targetY: number) => {
        docContext.setFillColor(241, 245, 249);
        docContext.roundedRect(targetX + 4, targetY + 13, 70, 54, 1.2, 1.2, 'F');

        // Draw camera body line
        docContext.setDrawColor(148, 163, 184);
        docContext.setLineWidth(0.35);
        docContext.rect(targetX + 33, targetY + 34, 12, 8, 'S');
        // lens
        docContext.circle(targetX + 39, targetY + 38, 3, 'S');

        docContext.setFont('Helvetica', 'normal');
        docContext.setFontSize(7.5);
        docContext.setTextColor(148, 163, 184);
        docContext.text('[REGISTRO FOTOGRÁFICO DE CAMPO]', targetX + 39, targetY + 47, { align: 'center' });
      };


      // PAGE 4: REGISTRO FOTOGRÁFICO TÉCNICO (Página 1 de 2)
      doc.addPage();
      drawCommonPageTemplate('Registro fotográfico técnico', 4);

      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.text('1 / 2', 190, 21, { align: 'right' });

      // Render Grid of Steps 1 to 4
      const gridPositions = [
        { x: 20, y: 30 }, // Step 1
        { x: 112, y: 30 }, // Step 2
        { x: 20, y: 151 }, // Step 3
        { x: 112, y: 151 }  // Step 4
      ];

      for (let index = 0; index < 4; index++) {
        const stepNum = index + 1;
        const pos = gridPositions[index];
        const step = d.dossier_steps?.find(s => s.step_index === stepNum);

        // Border card
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.2);
        doc.roundedRect(pos.x, pos.y, 78, 110, 2, 2, 'S');

        // Badge banner (Navy)
        doc.setFillColor(10, 28, 46);
        doc.roundedRect(pos.x + 4, pos.y + 4, 25, 6, 0.8, 0.8, 'F');
        doc.setFont('Helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(255, 255, 255);
        doc.text(`Etapa [${stepNum}]`, pos.x + 16.5, pos.y + 8.2, { align: 'center' });

        // Draw image or placeholder
        const preImg = loadedImages.find(img => img.index === stepNum);
        if (preImg && preImg.base64) {
          try {
            doc.addImage(preImg.base64, 'JPEG', pos.x + 4, pos.y + 13, 70, 54);
          } catch (e) {
            drawPhotoPlaceholder(doc, pos.x, pos.y);
          }
        } else {
          drawPhotoPlaceholder(doc, pos.x, pos.y);
        }

        // Title text label
        doc.setFont('Helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(10, 28, 46);
        doc.text(`[${defaultStepTitles[stepNum - 1]}]`, pos.x + 4, pos.y + 73);

        // Description / Caption
        doc.setFont('Helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(30, 41, 59);
        const descStr = step?.refined_text || step?.transcribed_text || '[Legenda e relatório tático de campo não coletados]';
        const splitDesc = doc.splitTextToSize(descStr, 70);
        doc.text(splitDesc, pos.x + 4, pos.y + 77);

        // Card footer details
        doc.setFont('Helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(148, 163, 184);
        const dt = step?.created_at ? new Date(step.created_at).toLocaleDateString('pt-BR') : new Date().toLocaleDateString('pt-BR');
        const loc = step?.local_especifico || `Poste #${10 * stepNum + 4} - ${d.location_city}`;
        doc.text(`[${dt}]   [${loc}]`, pos.x + 4, pos.y + 106);
      }


      // PAGE 5: REGISTRO FOTOGRÁFICO TÉCNICO (Página 2 de 2)
      doc.addPage();
      drawCommonPageTemplate('Registro fotográfico técnico', 5);

      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.text('2 / 2', 190, 21, { align: 'right' });

      // Steps 5 and 6 at the top grid row
      const gridPositionsP2 = [
        { x: 20, y: 30 }, // Step 5
        { x: 112, y: 30 } // Step 6
      ];

      for (let index = 0; index < 2; index++) {
        const stepNum = index + 5;
        const pos = gridPositionsP2[index];
        const step = d.dossier_steps?.find(s => s.step_index === stepNum);

        // Border card
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.2);
        doc.roundedRect(pos.x, pos.y, 78, 110, 2, 2, 'S');

        // Badge banner (Navy)
        doc.setFillColor(10, 28, 46);
        doc.roundedRect(pos.x + 4, pos.y + 4, 25, 6, 0.8, 0.8, 'F');
        doc.setFont('Helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(255, 255, 255);
        doc.text(`Etapa [${stepNum}]`, pos.x + 16.5, pos.y + 8.2, { align: 'center' });

        // Draw image or placeholder
        const preImg = loadedImages.find(img => img.index === stepNum);
        if (preImg && preImg.base64) {
          try {
            doc.addImage(preImg.base64, 'JPEG', pos.x + 4, pos.y + 13, 70, 54);
          } catch (e) {
            drawPhotoPlaceholder(doc, pos.x, pos.y);
          }
        } else {
          drawPhotoPlaceholder(doc, pos.x, pos.y);
        }

        // Title text label
        doc.setFont('Helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(10, 28, 46);
        doc.text(`[${defaultStepTitles[stepNum - 1]}]`, pos.x + 4, pos.y + 73);

        // Description / Caption
        doc.setFont('Helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(30, 41, 59);
        const descStr = step?.refined_text || step?.transcribed_text || '[Legenda e relatório tático de campo não coletados]';
        const splitDesc = doc.splitTextToSize(descStr, 70);
        doc.text(splitDesc, pos.x + 4, pos.y + 77);

        // Card footer details
        doc.setFont('Helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(148, 163, 184);
        const dt = step?.created_at ? new Date(step.created_at).toLocaleDateString('pt-BR') : new Date().toLocaleDateString('pt-BR');
        const loc = step?.local_especifico || `Poste #${10 * stepNum + 4} - ${d.location_city}`;
        doc.text(`[${dt}]   [${loc}]`, pos.x + 4, pos.y + 106);
      }

      // Bottom orange dashed container
      doc.setDrawColor(244, 123, 32);
      doc.setFillColor(255, 255, 255);
      doc.setLineWidth(0.3);
      doc.setLineDashPattern([2, 2], 0);
      doc.roundedRect(20, 151, 170, 40, 2, 2, 'FD');
      doc.setLineDashPattern([], 0);

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(244, 123, 32);
      const limitTxt = '[Adicionar mais páginas de registro fotográfico conforme o volume de fotos do serviço. Manter o padrão: moldura glass, badge de etapa, legenda técnica com descrição, data e local do ponto registrado.]';
      const splitLimit = doc.splitTextToSize(limitTxt, 160);
      doc.text(splitLimit, 25, 161);


      // PAGE 6: FECHAMENTO E ASSINATURA
      doc.addPage();
      drawCommonPageTemplate('Fechamento e assinatura', 6);

      // — Encerramento subtitle
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(244, 123, 32);
      doc.text('— Encerramento', 20, 36);

      // Encerramento box (dashed orange)
      doc.setDrawColor(244, 123, 32);
      doc.setFillColor(255, 255, 255);
      doc.setLineDashPattern([2, 2], 0);
      doc.roundedRect(20, 41, 170, 34, 1.5, 1.5, 'FD');
      doc.setLineDashPattern([], 0);

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(30, 41, 59);
      const clText = d.fechamento_tecnico || 'Sem parágrafo de encerramento cadastrado.';
      const splitCl = doc.splitTextToSize(clText, 162);
      doc.text(splitCl, 24, 46.5);

      // — Conformidade subtitle
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(244, 123, 32);
      doc.text('— Conformidade', 20, 86);

      // Parallel conformity status cards
      // Card 1: NR-35 (Trabaho em altura)
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.25);
      doc.roundedRect(20, 91, 82, 22, 1.5, 1.5, 'FD');

      // Tick icon box
      doc.setFillColor(240, 253, 250); // teal-50
      doc.roundedRect(23, 94.5, 15, 15, 1, 1, 'F');
      
      doc.setTextColor(13, 148, 136); // teal-600
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(14);
      doc.text('✓', 30.5, 105, { align: 'center' });

      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(10, 28, 46);
      doc.text('NR-35', 42, 99.5);

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('Trabalho em altura', 42, 103.5);

      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(d.nr35_atestada ? 13 : 100, d.nr35_atestada ? 148 : 116, d.nr35_atestada ? 136 : 139);
      doc.text(d.nr35_atestada ? 'CONFORME (ATESTADO)' : 'NÃO REQUISITADO', 42, 108);

      // Card 2: NR-10 (Segurança elétrica)
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(108, 91, 82, 22, 1.5, 1.5, 'FD');

      // Lightning icon box
      doc.setFillColor(254, 243, 199); // amber-100
      doc.roundedRect(111, 94.5, 15, 15, 1, 1, 'F');
      
      doc.setTextColor(217, 119, 6); // amber-600
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('⚡', 118.5, 105, { align: 'center' });

      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(10, 28, 46);
      doc.text('NR-10', 130, 99.5);

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('Segurança em eletricidade', 130, 103.5);

      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(d.nr10_atestada ? 13 : 100, d.nr10_atestada ? 148 : 116, d.nr10_atestada ? 136 : 139);
      doc.text(d.nr10_atestada ? 'CONFORME (ATESTADO)' : 'NÃO REQUISITADO', 130, 108);

      // — Responsável técnico subtitle
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(244, 123, 32);
      doc.text('— Responsável técnico', 20, 124);

      // Rafael's Profile box
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(20, 129, 170, 26, 1.5, 1.5, 'FD');

      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(10, 28, 46);
      doc.text('Rafael', 25, 136.5);
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      doc.text('•  Fundador / Diretor', 36, 136.5);

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text('Contato: +55 47 99278-0061  |  E-mail: rafael@rsainfralink.com.br', 25, 143);
      doc.text('RSA Infralink Eixo Sul S/A  •  Laudo emitido por integridade criptográfica', 25, 149);

      // Signatures row
      doc.setDrawColor(10, 28, 46);
      doc.setLineWidth(0.35);
      doc.line(20, 222, 95, 222);

      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(10, 28, 46);
      doc.text(`[${d.client_name.toUpperCase()}]`, 20, 227);

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('Cliente • Homologação Técnica • Data: ____/____/______', 20, 232);

      // Right signature
      doc.line(115, 222, 190, 222);

      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(10, 28, 46);
      doc.text('Rafael', 115, 227);

      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('Responsável Técnico • RSA Infralink S/A', 115, 232);


      // Save PDF
      const pdfName = `dossie_rsa_os_${d.id.substring(0, 6)}_${d.client_name.toLowerCase().replace(/\s+/g, '_')}.pdf`;
      doc.save(pdfName);
      addToast('success', 'Laudo PDF Baixado', `Dossiê Técnico da ${d.client_name} salvo em PDF.`);
    } catch (err: any) {
      console.error(err);
      addToast('error', 'Falha ao Compilar PDF', `Erro interno: ${err.message || err}`);
    }
  };

  // Simulated Offline and Network state
  const [simulatedOffline, setSimulatedOffline] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.navigator) {
      return window.navigator.onLine;
    }
    return true;
  });
  
  // Offline sync queue state
  const [offlineSyncQueue, setOfflineSyncQueue] = useState<{ id: string; url: string; method: string; body: any }[]>(() => {
    const cachedQueue = safeGetStorage('rsa_sync_queue');
    if (cachedQueue) {
      try {
        return JSON.parse(cachedQueue);
      } catch (e) {
        console.error("Failed to parse cached sync queue:", e);
      }
    }
    return [];
  });

  const networkStatus = isOnline && !simulatedOffline;

  // Local storage state test flag
  const [localStorageBlocked, setLocalStorageBlocked] = useState<boolean>(() => {
    try {
      if (typeof window === 'undefined') return false;
      const testKey = '__rsa_storage_test__';
      localStorage.setItem(testKey, 'test');
      localStorage.removeItem(testKey);
      return false;
    } catch (e) {
      return true;
    }
  });

  // In-memory update handler for instant local PWA reflection
  const onUpdateDossierLocal = (updatedDossier: Dossier) => {
    setDossiers(prev => prev.map(d => d.id === updatedDossier.id ? updatedDossier : d));
  };

  // Magic Link Handshake State
  const [magicLinkHandshake, setMagicLinkHandshake] = useState<{
    active: boolean;
    token: string;
    message: string;
    status: 'pending' | 'success' | 'error';
  } | null>(null);

  // Volatile MAP cache / In-Memory cache fallback for sandboxed environments (PWA)
  const [inMemorySession, setInMemorySession] = useState<{
    isAuthenticated: boolean;
    user: string;
    token: string;
  } | null>(null);

  // Active dossier for Field / Client view
  const activeDossier = useMemo(() => {
    return dossiers.find(d => d.id === selectedDossierId) || dossiers[0];
  }, [dossiers, selectedDossierId]);

  // Flush background sync queue
  const flushSyncQueue = async (queueToFlush = offlineSyncQueue) => {
    if (queueToFlush.length === 0) return;
    
    if ((typeof navigator !== 'undefined' && !navigator.onLine) || simulatedOffline) {
      addToast('warning', 'Sincronização Suspensa', 'O dispositivo simula offline no momento. O sincronismo automático ocorrerá ao reestabelecer o sinal de rede.');
      return;
    }

    addToast('sync', 'Sincronizando Dados', `Iniciando upload de ${queueToFlush.length} registros de campo em lote tático...`, 0);

    const successfulIds: string[] = [];
    const failedQueue: typeof offlineSyncQueue = [];

    // Process in batch of max 36 with 80ms tactical delay (Decision 1-A / Decision 5)
    const batchSize = Math.min(36, queueToFlush.length);
    for (let i = 0; i < batchSize; i++) {
      const item = queueToFlush[i];
      try {
        await new Promise(resolve => setTimeout(resolve, 80));

        const response = await fetch(item.url, {
          method: item.method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item.body)
        });

        if (response.ok) {
          successfulIds.push(item.id);
        } else {
          failedQueue.push(item);
        }
      } catch (err) {
        console.error(`Error during batch sync for item ${item.id}:`, err);
        failedQueue.push(item);
      }
    }

    const remainingQueue = [...failedQueue, ...queueToFlush.slice(batchSize)];
    setOfflineSyncQueue(remainingQueue);
    safeSetStorage('rsa_sync_queue', JSON.stringify(remainingQueue));

    // Clear sync toasts
    setToasts(prev => prev.filter(t => t.type !== 'sync'));

    if (successfulIds.length > 0) {
      addToast('success', 'Atualização Efetuada', `${successfulIds.length} etapas técnicas transmitidas e consolidadas com sucesso na nuvem.`);
      fetchDossiers();
    }

    if (failedQueue.length > 0) {
      addToast('error', 'Falha Parcial no Sincronismo', `${failedQueue.length} registros falharam na transmissão. Tentando novamente em breve.`);
    }
  };

  // Fetch dossiers on mount
  const fetchDossiers = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/dossiers');
      if (!res.ok) {
        throw new Error(`HTTP status ${res.status}`);
      }
      const data = await res.json();
      if (data.dossiers) {
        setDossiers(data.dossiers);
        // Automatically select the first draft or available dossier if none selected
        if (!selectedDossierId && data.dossiers.length > 0) {
          const draft = data.dossiers.find((d: Dossier) => d.status === 'rascunho') || data.dossiers[0];
          setSelectedDossierId(draft.id);
        }
      }
    } catch (err) {
      console.error("Error fetching dossiers:", err);
      addToast('error', 'Falha na Sincronização do Banco', 'Não foi possível carregar os dossiês do servidor. Ativando cache de leitura local.', 5000);
    } finally {
      setLoading(false);
    }
  };

  // Show restricted sandbox environment warning once on mount
  useEffect(() => {
    if (localStorageBlocked) {
      setTimeout(() => {
        addToast('warning', 'Ambiente Sandbox Restrito', 'O sandbox do iFrame bloqueou o armazenamento local físico. Ativamos a persistência híbrida em RAM volátil de contingência.', 6000);
      }, 1000);
    }
  }, [localStorageBlocked]);

  // Monitor physical network status transitions safely
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      addToast('info', 'Sinal Restabelecido', 'Dispositivo online! Sincronizando alterações locais acumuladas...');
      setTimeout(() => {
        flushSyncQueue();
      }, 1000);
    };
    const handleOffline = () => {
      setIsOnline(false);
      addToast('warning', 'Sinal de Rede Perdido', 'O dispositivo entrou em modo offline físico. Lógica resiliente de contingência em cache local ativa.');
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      }
    };
  }, [offlineSyncQueue, simulatedOffline]);

  useEffect(() => {
    setTimeout(() => {
      fetchDossiers();
    }, 0);

    // Simulating checking query strings (?token=... or ?os=...)
    const params = new URLSearchParams(window.location.search);
    const token = params.get('token');
    const osId = params.get('os');

    if (token) {
      setTimeout(() => {
        setMagicLinkHandshake({
          active: true,
          token: token,
          message: "Detectando convite de WhatsApp... Iniciando Handshake automático via Supabase Auth...",
          status: 'pending'
        });

        // Simulate handshake
        setTimeout(() => {
          setInMemorySession({
            isAuthenticated: true,
            user: "Técnico Especialista em Telecomunicações",
            token: token
          });
          setMagicLinkHandshake(prev => prev ? {
            ...prev,
            message: "Conexão estabelecida! Armazenado em In-Memory Session Cache (Fallback de Sandbox de Iframe). Redirecionando para campo...",
            status: 'success'
          } : null);

          if (osId) {
            setSelectedDossierId(osId);
          }

          setTimeout(() => {
            setMagicLinkHandshake(null);
            setActiveTab('campo');
          }, 2000);
        }, 1800);
      }, 0);
    }
  }, []);

  return (
    <div className={`min-h-screen relative overflow-hidden flex flex-col font-sans transition-all duration-300 ${isLightMode ? 'high-contrast-light' : 'bg-brand-navy text-brand-offwhite'}`}>
      
      {/* Decorative Glow elements */}
      <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-brand-cyan/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-10 right-1/4 w-[600px] h-[600px] bg-brand-orange/5 rounded-full blur-3xl pointer-events-none" />

      {/* Header switcher - Top bar for demonstration purposes */}
      <header className="sticky top-0 z-50 bg-brand-navy/90 border-b border-white/10 backdrop-blur-md px-4 py-3 flex flex-col md:flex-row justify-between items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded bg-brand-cyan/10 border border-brand-cyan/25 flex items-center justify-center">
            <Workflow className="w-6 h-6 text-brand-cyan animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono tracking-widest text-brand-cyan uppercase">RSA INFRALINK</span>
              <span className="text-[9px] bg-brand-orange/20 border border-brand-orange/40 text-brand-orange px-1.5 py-0.5 rounded font-mono uppercase">Eixo Sul</span>
            </div>
            <h1 className="text-md font-display font-bold tracking-tight">Gerador de Dossiês Inteligente</h1>
          </div>
        </div>

        {/* Persona Navigation Tabs */}
        <div className="flex items-center p-1 bg-white/5 border border-white/10 rounded-lg">
          <button
            onClick={() => setActiveTab('campo')}
            className={`flex items-center gap-2 px-3 py-1.5 text-xs font-display font-medium rounded-md transition-all ${
              activeTab === 'campo'
                ? 'bg-brand-cyan text-brand-navy font-bold shadow'
                : 'text-brand-offwhite/70 hover:text-brand-offwhite hover:bg-white/5'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            📱 Técnico de Campo
          </button>
          <button
            onClick={() => setActiveTab('dubes')}
            className={`flex items-center gap-2 px-3 py-1.5 text-xs font-display font-medium rounded-md transition-all ${
              activeTab === 'dubes'
                ? 'bg-brand-cyan text-brand-navy font-bold shadow'
                : 'text-brand-offwhite/70 hover:text-brand-offwhite hover:bg-white/5'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            🖥️ Dashboard (Revisão)
            {dossiers.some(d => d.has_forbidden_word || d.status === 'pendente_revisao') && (
              <span className="w-2 h-2 bg-brand-orange rounded-full animate-ping" />
            )}
          </button>
          <button
            onClick={() => setActiveTab('cliente')}
            className={`flex items-center gap-2 px-3 py-1.5 text-xs font-display font-medium rounded-md transition-all ${
              activeTab === 'cliente'
                ? 'bg-brand-cyan text-brand-navy font-bold shadow'
                : 'text-brand-offwhite/70 hover:text-brand-offwhite hover:bg-white/5'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            🌐 Visualização Cliente
          </button>
        </div>

        <div className="flex items-center flex-wrap gap-2.5 justify-center md:justify-end">
          {/* Contraste Solar Theme Switcher (Decision 2-A / Light Mode) */}
          <button
            onClick={() => {
              setIsLightMode(!isLightMode);
              addToast('info', isLightMode ? 'Modo Noturno' : 'Contraste Solar Ativado', isLightMode ? 'Interface alterada para visualização noturna de campo.' : 'Interface de alta legibilidade solar ativada para técnicos sob sol forte.');
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-mono uppercase border cursor-pointer transition-all ${
              isLightMode
                ? 'bg-amber-100 border-amber-500 text-amber-700 font-bold'
                : 'bg-white/5 border-white/10 hover:border-brand-cyan text-brand-offwhite hover:text-brand-cyan'
            }`}
            title="Alternar Contraste de Alta Legibilidade Solar"
          >
            {isLightMode ? (
              <>
                <Moon className="w-3.5 h-3.5" />
                <span>Modo Escuro</span>
              </>
            ) : (
              <>
                <Sun className="w-3.5 h-3.5 text-brand-orange animate-[spin_8s_linear_infinite]" />
                <span>Contraste Solar</span>
              </>
            )}
          </button>

          {/* Simulated Offline Switcher */}
          <button
            onClick={() => {
              const nextVal = !simulatedOffline;
              setSimulatedOffline(nextVal);
              if (nextVal) {
                addToast('warning', 'Modo Offline Ativado', 'O dispositivo simula ausência de sinal. Alterações de campo serão salvas em cache físico local.');
              } else {
                addToast('success', 'Sinal de Rede Restabelecido', 'Dispositivo online! Iniciando sincronização em segundo plano dos registros acumulados...');
                setTimeout(() => {
                  flushSyncQueue();
                }, 800);
              }
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[10px] font-mono uppercase border cursor-pointer transition-all ${
              simulatedOffline
                ? 'bg-brand-orange/10 border-brand-orange text-brand-orange animate-pulse'
                : 'bg-brand-cyan/5 border-brand-cyan/30 hover:border-brand-cyan text-brand-cyan'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${simulatedOffline ? 'bg-brand-orange animate-ping' : 'bg-brand-cyan'}`} />
            {simulatedOffline ? 'OFFLINE (SIMULADO)' : 'REDE: ATIVA'}
          </button>
          
          {/* Pending Sync Badge */}
          {offlineSyncQueue.length > 0 && (
            <button
              onClick={() => flushSyncQueue()}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[10px] font-mono bg-brand-orange/20 border border-brand-orange text-brand-orange hover:bg-brand-orange hover:text-brand-navy transition-all animate-bounce cursor-pointer"
            >
              <RefreshCw className="w-3 h-3 animate-spin" />
              <span>SYNC ({offlineSyncQueue.length})</span>
            </button>
          )}

          <a
            href={WHATSAPP_CTA}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-xs font-display bg-brand-orange/10 hover:bg-brand-orange/20 border border-brand-orange/40 hover:border-brand-orange text-brand-orange px-3 py-1.5 rounded-lg font-medium transition-all"
          >
            <Phone className="w-3.5 h-3.5" />
            WhatsApp Comercial
          </a>
        </div>
      </header>

      {/* Magic Link Handshake overlay */}
      <AnimatePresence>
        {magicLinkHandshake && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-brand-navy/95 backdrop-blur-md flex items-center justify-center p-4"
          >
            <div className="max-w-md w-full liquid-glass p-8 rounded-2xl border border-white/10 flex flex-col items-center text-center gap-4">
              <div className="w-16 h-16 rounded-full bg-brand-cyan/10 border border-brand-cyan/30 flex items-center justify-center text-brand-cyan animate-bounce">
                {magicLinkHandshake.status === 'pending' ? (
                  <RefreshCw className="w-8 h-8 animate-spin" />
                ) : (
                  <CheckCircle className="w-8 h-8" />
                )}
              </div>
              <h2 className="text-xl font-display font-bold">Autenticação por WhatsApp</h2>
              <p className="text-sm text-brand-muted">{magicLinkHandshake.message}</p>
              <div className="w-full bg-white/5 rounded-full h-1 overflow-hidden mt-2">
                <div className="bg-brand-cyan h-full w-2/3 animate-[shimmer_1.5s_infinite]" style={{
                  backgroundImage: 'linear-gradient(90deg, transparent, rgba(56,214,200,0.5), transparent)',
                }} />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main content body */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 flex flex-col gap-6">
        
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3">
            <RefreshCw className="w-8 h-8 text-brand-cyan animate-spin" />
            <p className="text-xs font-mono text-brand-muted uppercase">Sincronizando Banco de Dados...</p>
          </div>
        ) : (
          <>
            {/* PERSONA 1: TECNICO DE CAMPO (Checklist & PWA) */}
            {activeTab === 'campo' && (
              <TechnicianView
                dossiers={dossiers}
                activeDossier={activeDossier}
                setSelectedDossierId={setSelectedDossierId}
                fetchDossiers={fetchDossiers}
                networkStatus={networkStatus}
                addToast={addToast}
                removeToast={removeToast}
                offlineSyncQueue={offlineSyncQueue}
                updateSyncQueue={setOfflineSyncQueue}
                onUpdateDossierLocal={onUpdateDossierLocal}
              />
            )}

            {/* PERSONA 2: DUBES DASHBOARD (Admin Inline Edit) */}
            {activeTab === 'dubes' && (
              <AdminDashboardView
                dossiers={dossiers}
                fetchDossiers={fetchDossiers}
                setSelectedDossierId={setSelectedDossierId}
                setActiveTab={setActiveTab}
                networkStatus={networkStatus}
                addToast={addToast}
                criticalAlerts={criticalAlerts}
                onAcknowledgeAlert={handleAcknowledgeAlert}
                onDownloadPDF={handleDownloadPDF}
              />
            )}

            {/* PERSONA 3: PUBLIC DOSSIER (Client view in Liquid Signal theme) */}
            {activeTab === 'cliente' && (
              <PublicDossierView
                dossiers={dossiers}
                activeDossier={activeDossier}
                setSelectedDossierId={setSelectedDossierId}
                onDownloadPDF={handleDownloadPDF}
              />
            )}
          </>
        )}
      </main>

      {/* Toast Notification Center (Liquid Signal) */}
      <div className="fixed bottom-4 right-4 z-[9999] flex flex-col gap-3 max-w-sm w-full p-4 md:p-0 pointer-events-none">
        <AnimatePresence>
          {toasts.map(toast => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 50, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.2 } }}
              layout
              className="pointer-events-auto w-full backdrop-blur-xl border rounded-xl p-4 flex gap-3 shadow-2xl relative overflow-hidden text-left"
              style={{
                backgroundColor: 'rgba(10, 28, 46, 0.85)',
                borderColor: toast.type === 'success' || toast.type === 'sync'
                  ? 'rgba(56, 214, 200, 0.25)'
                  : toast.type === 'error' || toast.type === 'warning'
                  ? 'rgba(244, 123, 32, 0.3)'
                  : 'rgba(255, 255, 255, 0.15)',
                boxShadow: toast.type === 'success' || toast.type === 'sync'
                  ? '0 10px 30px -10px rgba(56, 214, 200, 0.15)'
                  : toast.type === 'error' || toast.type === 'warning'
                  ? '0 10px 30px -10px rgba(244, 123, 32, 0.15)'
                  : '0 10px 30px -10px rgba(0, 0, 0, 0.5)',
              }}
            >
              {/* Top-lit reflection border for tridimensional look */}
              <div className="absolute top-0 left-0 right-0 h-[1px] bg-white/10" />

              <div className="flex-shrink-0 mt-0.5">
                {toast.type === 'success' && <CheckCircle className="w-5 h-5 text-brand-cyan" />}
                {toast.type === 'error' && <ShieldAlert className="w-5 h-5 text-brand-orange" />}
                {toast.type === 'warning' && <AlertTriangle className="w-5 h-5 text-brand-orange" />}
                {toast.type === 'sync' && <RefreshCw className="w-5 h-5 text-brand-cyan animate-spin" />}
                {toast.type === 'info' && <Activity className="w-5 h-5 text-brand-cyan" />}
              </div>

              <div className="flex-1 flex flex-col gap-0.5">
                <h4 className="text-xs font-display font-bold text-brand-offwhite uppercase tracking-wide">
                  {toast.title}
                </h4>
                <p className="text-[10px] text-brand-muted font-sans leading-relaxed">
                  {toast.message}
                </p>
              </div>

              <button
                onClick={() => removeToast(toast.id)}
                className="text-white/30 hover:text-white/70 text-xs font-mono p-1 self-start transition-colors"
              >
                ✕
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Footer */}
      <footer className="border-t border-white/10 bg-brand-navy/60 backdrop-blur-sm py-4 px-6 mt-12 text-center text-xs text-brand-muted font-mono flex flex-col md:flex-row justify-between items-center gap-2">
        <div>
          © 2026 RSA INFRALINK. Todos os direitos reservados. Operações Estritas Eixo Sul.
        </div>
        <div className="flex items-center gap-4">
          <span>SINAL: 4G/LTE OK</span>
          <span className="text-brand-cyan font-bold">Responsável Técnico: Rafael</span>
        </div>
      </footer>
    </div>
  );
}

// ==========================================
// PERSONA 1: TECNICO DE CAMPO VIEW
// ==========================================
function TechnicianView({
  dossiers,
  activeDossier,
  setSelectedDossierId,
  fetchDossiers,
  networkStatus,
  addToast,
  removeToast,
  offlineSyncQueue,
  updateSyncQueue,
  onUpdateDossierLocal
}: {
  dossiers: Dossier[];
  activeDossier: Dossier;
  setSelectedDossierId: (id: string) => void;
  fetchDossiers: () => Promise<void>;
  networkStatus: boolean;
  addToast: (type: Toast['type'], title: string, message: string, duration?: number) => string;
  removeToast: (id: string) => void;
  offlineSyncQueue: { id: string; url: string; method: string; body: any }[];
  updateSyncQueue: (queue: { id: string; url: string; method: string; body: any }[]) => void;
  onUpdateDossierLocal: (dossier: Dossier) => void;
}) {
  const [currentStepIdx, setCurrentStepIdx] = useState<number>(1);
  const [inputText, setInputText] = useState<string>('');
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [imageFile, setImageFile] = useState<string | null>(null);
  const [compressing, setCompressing] = useState<boolean>(false);
  const [processingIA, setProcessingIA] = useState<boolean>(false);

  // States for client-side Image Editor (Rotation and Crop)
  const [originalImage, setOriginalImage] = useState<string | null>(null);
  const [isEditingImage, setIsEditingImage] = useState<boolean>(false);
  const [rotation, setRotation] = useState<number>(0);
  const [cropLeft, setCropLeft] = useState<number>(0);
  const [cropRight, setCropRight] = useState<number>(0);
  const [cropTop, setCropTop] = useState<number>(0);
  const [cropBottom, setCropBottom] = useState<number>(0);

  // States for Offline Backup and QR Sync
  const [showQrModal, setShowQrModal] = useState<boolean>(false);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');

  // States for Hands-free Voice Commands (Web Speech API)
  const [handsFreeActive, setHandsFreeActive] = useState<boolean>(false);
  const [voiceStatus, setVoiceStatus] = useState<'idle' | 'listening' | 'matched' | 'unrecognized'>('idle');
  const [lastCommand, setLastCommand] = useState<string>('');
  const recognitionRef = useRef<any>(null);

  // Field validation flags (Decision 2-C) - Weak Data guard inputs (derived from state)
  const forceCheckboxes = inputText.length > 0 && inputText.length < 15;
  const [checkbox1, setCheckbox1] = useState<boolean>(false);
  const [checkbox2, setCheckbox2] = useState<boolean>(false);
  const [checkbox3, setCheckbox3] = useState<boolean>(false);

  // NR Checklist manual triggers (Decision 3-B)
  const [nr35Checked, setNr35Checked] = useState<boolean>(activeDossier?.nr35_atestada || false);
  const [nr10Checked, setNr10Checked] = useState<boolean>(activeDossier?.nr10_atestada || false);

  // Metadados inputs
  const [kmCab, setKmCab] = useState<number>(activeDossier?.km_cabeamento || 0);
  const [pontosAnc, setPontosAnc] = useState<number>(activeDossier?.pontos_ancoragem || 0);
  const [resOhm, setResOhm] = useState<number>(activeDossier?.resistencia_ohm || 0);
  const [dataInicio, setDataInicio] = useState<string>(activeDossier?.data_inicio || '');
  const [dataFim, setDataFim] = useState<string>(activeDossier?.data_fim || '');
  const [diasExec, setDiasExec] = useState<number>(activeDossier?.dias_execucao || 1);
  const [localEspecifico, setLocalEspecifico] = useState<string>('');

  // Geolocation & Radar tracker state (Decision 2-B / GPS Anchor tracking)
  const [geoCoords, setGeoCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [tracking, setTracking] = useState<boolean>(false);
  const [anchorDistance, setAnchorDistance] = useState<number | null>(null);

  // Next anchor coordinates: SC/RS/PR region centered based on OS details
  const nextAnchorCoords = useMemo(() => {
    if (!activeDossier) return { lat: -27.5954, lon: -48.5480 };
    // Determinate stable lat/lon from OS client name hash
    const hash = activeDossier.client_name.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const latOffset = ((hash % 100) - 50) / 10000; // very close offset (approx 50m to 300m)
    const lonOffset = ((hash % 80) - 40) / 10000;
    
    // Base center for Eixo Sul Cities (Fpolis, Poa, Joinville)
    let baseLat = -27.5954;
    let baseLon = -48.5480;
    if (activeDossier.location_city.toLowerCase().includes('porto') || activeDossier.location_city.toLowerCase().includes('alegre')) {
      baseLat = -30.0346;
      baseLon = -51.2177;
    } else if (activeDossier.location_city.toLowerCase().includes('curitiba')) {
      baseLat = -25.4290;
      baseLon = -49.2671;
    } else if (activeDossier.location_city.toLowerCase().includes('joinville')) {
      baseLat = -26.3015;
      baseLon = -48.8461;
    }
    return {
      lat: baseLat + latOffset,
      lon: baseLon + lonOffset
    };
  }, [activeDossier]);

  useEffect(() => {
    let watchId: number | undefined;
    if (tracking) {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setTimeout(() => {
          setGeoError("Geolocalização não suportada no seu navegador.");
        }, 0);
        return;
      }
      
      addToast('info', 'GPS Ativado', 'Buscando coordenadas de alta precisão do dispositivo de campo...');
      
      watchId = navigator.geolocation.watchPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          setGeoCoords({ lat: latitude, lon: longitude });
          setGeoError(null);
          
          // Distance in meters (haversine)
          const R = 6371000;
          const phi1 = (latitude * Math.PI) / 180;
          const phi2 = (nextAnchorCoords.lat * Math.PI) / 180;
          const deltaPhi = ((nextAnchorCoords.lat - latitude) * Math.PI) / 180;
          const deltaLambda = ((nextAnchorCoords.lon - longitude) * Math.PI) / 180;

          const a = Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
                    Math.cos(phi1) * Math.cos(phi2) *
                    Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
          const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
          const dist = R * c;
          setAnchorDistance(Math.round(dist));
        },
        (err) => {
          console.warn("GPS Access Denied/Error - Using reliable field simulation:", err);
          setGeoError("Sinal GPS restrito por Sandbox/Iframe. Utilizando contingência ativa.");
          
          // High fidelity field simulation
          const simLat = nextAnchorCoords.lat + 0.00035; // ~35 meters
          const simLon = nextAnchorCoords.lon - 0.00028;
          setGeoCoords({ lat: simLat, lon: simLon });
          setAnchorDistance(42); // 42 meters
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
    } else {
      setTimeout(() => {
        setGeoCoords(null);
        setAnchorDistance(null);
      }, 0);
    }

    return () => {
      if (watchId !== undefined && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, [tracking, nextAnchorCoords]);

  useEffect(() => {
    if (activeDossier) {
      setTimeout(() => {
        setNr35Checked(activeDossier.nr35_atestada);
        setNr10Checked(activeDossier.nr10_atestada);
        setKmCab(activeDossier.km_cabeamento);
        setPontosAnc(activeDossier.pontos_ancoragem);
        setResOhm(activeDossier.resistencia_ohm);
        setDataInicio(activeDossier.data_inicio || '');
        setDataFim(activeDossier.data_fim || '');
        setDiasExec(activeDossier.dias_execucao || 1);
        
        const currentStep = activeDossier.dossier_steps?.find(s => s.step_index === currentStepIdx);
        setInputText(currentStep?.transcribed_text || '');
        setImageFile(currentStep?.image_url || null);
        setLocalEspecifico(currentStep?.local_especifico || '');
      }, 0);
    }
  }, [activeDossier, currentStepIdx]);

  // -------------------------------------------------------------
  // OFFLINE BACKUP & QR CODE SYNCHRONIZATION HANDLERS
  // -------------------------------------------------------------
  const handleExportBackup = () => {
    try {
      const backupData = {
        exportedAt: new Date().toISOString(),
        offlineSyncQueue,
        activeDossierId: activeDossier?.id,
        activeDossierData: activeDossier,
      };
      const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rsa-backup-offline-${activeDossier?.client_name.replace(/\s+/g, '-').toLowerCase()}-${new Date().toISOString().slice(0,10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      addToast('success', 'Backup Exportado', 'Fila offline e dados locais gravados em arquivo JSON com sucesso.');
    } catch (err) {
      console.error(err);
      addToast('error', 'Falha no Export', 'Não foi possível gerar o arquivo de backup.');
    }
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const data = JSON.parse(event.target?.result as string);
        if (data.offlineSyncQueue && Array.isArray(data.offlineSyncQueue)) {
          const mergedQueue = [...offlineSyncQueue, ...data.offlineSyncQueue];
          // Deduplicate items
          const uniqueQueue = mergedQueue.filter((v, i, a) => a.findIndex(t => t.id === v.id) === i);
          
          updateSyncQueue(uniqueQueue);
          safeSetStorage('rsa_sync_queue', JSON.stringify(uniqueQueue));
          
          if (data.activeDossierData) {
            onUpdateDossierLocal(data.activeDossierData);
          }
          addToast('success', 'Backup Restaurado', `Sincronismo importado: ${data.offlineSyncQueue.length} itens mesclados à fila offline.`);
        } else {
          addToast('error', 'Formato Inválido', 'O arquivo JSON não contém uma estrutura de backup RSA válida.');
        }
      } catch (err) {
        console.error(err);
        addToast('error', 'Falha na Restauração', 'Erro ao ler ou processar o arquivo de backup JSON.');
      }
    };
    reader.readAsText(file);
  };

  const handleGenerateQrSync = async () => {
    try {
      // Create a super compact payload to ensure it fits perfectly into the QR Code capacity
      const compactPayload = {
        q: offlineSyncQueue.map(item => ({
          id: item.id,
          url: item.url,
          m: item.method,
          b: {
            dossier_id: item.body?.dossier_id,
            client_name: item.body?.client_name,
            location_city: item.body?.location_city,
            km_cabeamento: item.body?.km_cabeamento,
            pontos_ancoragem: item.body?.pontos_ancoragem,
            resistencia_ohm: item.body?.resistencia_ohm,
            nr35_atestada: item.body?.nr35_atestada,
            nr10_atestada: item.body?.nr10_atestada,
            dossier_steps: item.body?.dossier_steps?.map((s: any) => ({
              idx: s.step_index,
              txt: s.transcribed_text,
              ok: s.status_ok
            }))
          }
        })),
        v: "1.0"
      };

      const jsonStr = JSON.stringify(compactPayload);
      const dataUrl = await QRCode.toDataURL(jsonStr, {
        margin: 2,
        width: 320,
        color: {
          dark: '#0a1c2e', // Navy
          light: '#faf9f5' // Off-white
        }
      });
      setQrCodeDataUrl(dataUrl);
      setShowQrModal(true);
      addToast('success', 'QR Code Gerado', 'Escaneie com outro dispositivo para herdar a fila de sincronismo.');
    } catch (err) {
      console.error("QR Code generation error:", err);
      addToast('error', 'Fila Muito Extensa', 'Sua fila offline excede o limite prático do QR Code. Por favor utilize a exportação de backup (.JSON).');
    }
  };

  // -------------------------------------------------------------
  // EXPERIMENTAL WEB SPEECH API HANDS-FREE VOICE COMMAND ENGINE
  // -------------------------------------------------------------
  const processVoiceCommand = (text: string) => {
    setVoiceStatus('listening');
    let matched = false;
    let cmd = '';

    const cleanedText = text.toLowerCase().trim();

    if (cleanedText.includes('salvar') || cleanedText.includes('gravar') || cleanedText.includes('guardar')) {
      matched = true;
      cmd = 'Salvar';
      setLastCommand('Salvar');
      setVoiceStatus('matched');
      addToast('success', 'Comando Reconhecido', 'Executando gravação e sincronização da etapa ativa...');
      handleSaveStep();
    } else if (cleanedText.includes('próximo') || cleanedText.includes('proximo') || cleanedText.includes('avançar') || cleanedText.includes('avancar')) {
      matched = true;
      cmd = 'Avançar';
      setLastCommand('Avançar');
      setVoiceStatus('matched');
      addToast('success', 'Comando Reconhecido', 'Avançando roteiro para a próxima etapa...');
      if (currentStepIdx < 6) {
        setCurrentStepIdx(prev => prev + 1);
      } else {
        addToast('info', 'Fim do Roteiro', 'Você já está na última etapa.');
      }
    } else if (cleanedText.includes('segurança') || cleanedText.includes('seguranca') || cleanedText.includes('altura') || cleanedText.includes('nr35') || cleanedText.includes('nr 35') || cleanedText.includes('conforme')) {
      matched = true;
      cmd = 'Marcar Conforme / NR-35';
      setLastCommand('NR-35 Atestada');
      setVoiceStatus('matched');
      addToast('success', 'Comando Reconhecido', 'Selos de segurança e itens de conformidade operacional ativados!');
      if (currentStepIdx === 4) {
        setNr35Checked(true);
      } else if (currentStepIdx === 5) {
        setNr10Checked(true);
      }
      setCheckbox1(true);
      setCheckbox2(true);
      setCheckbox3(true);
    }

    if (!matched) {
      setVoiceStatus('unrecognized');
      setTimeout(() => {
        setVoiceStatus('listening');
      }, 1500);
    } else {
      if (typeof window !== 'undefined' && window.navigator && window.navigator.vibrate) {
        window.navigator.vibrate([40, 30, 40]);
      }
      setTimeout(() => {
        setVoiceStatus('listening');
      }, 2000);
    }
  };

  // Continuous speech recognition binding
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      if (handsFreeActive) {
        setTimeout(() => setVoiceStatus('listening'), 0); // Keep visual state active to allow simulation
      } else {
        setTimeout(() => setVoiceStatus('idle'), 0);
      }
      return;
    }

    if (handsFreeActive) {
      try {
        const rec = new SpeechRecognition();
        rec.continuous = true;
        rec.interimResults = false;
        rec.lang = 'pt-BR';

        rec.onstart = () => {
          setVoiceStatus('listening');
        };

        rec.onresult = (event: any) => {
          const lastResultIdx = event.results.length - 1;
          const transcript = event.results[lastResultIdx][0].transcript;
          processVoiceCommand(transcript);
        };

        rec.onerror = (err: any) => {
          console.warn("Speech error:", err);
        };

        rec.onend = () => {
          // Restart immediately if active
          if (handsFreeActive) {
            try { rec.start(); } catch (e) {}
          }
        };

        recognitionRef.current = rec;
        rec.start();
      } catch (e) {
        console.error("Speech init crash:", e);
      }
    } else {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (e) {}
        recognitionRef.current = null;
      }
      setTimeout(() => setVoiceStatus('idle'), 0);
    }

    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch (e) {}
      }
    };
  }, [handsFreeActive]);

  // -------------------------------------------------------------
  // CLIENT-SIDE IMAGE ROTATION & CROPPING CANVAS ENGINE
  // -------------------------------------------------------------
  const applyImageEdits = () => {
    const srcToUse = originalImage || imageFile;
    if (!srcToUse) return;

    setCompressing(true);
    setIsEditingImage(false);

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const isSwapped = rotation === 90 || rotation === 270;
      const origWidth = img.width;
      const origHeight = img.height;

      // Draw original onto offscreen rotation canvas
      const rotCanvas = document.createElement('canvas');
      rotCanvas.width = isSwapped ? origHeight : origWidth;
      rotCanvas.height = isSwapped ? origWidth : origHeight;
      const rotCtx = rotCanvas.getContext('2d');
      if (!rotCtx) {
        setCompressing(false);
        return;
      }

      rotCtx.translate(rotCanvas.width / 2, rotCanvas.height / 2);
      rotCtx.rotate((rotation * Math.PI) / 180);
      rotCtx.drawImage(img, -origWidth / 2, -origHeight / 2);

      // Crop calculation based on rotated margins
      const rotWidth = rotCanvas.width;
      const rotHeight = rotCanvas.height;

      const xStart = (cropLeft / 100) * rotWidth;
      const yStart = (cropTop / 100) * rotHeight;
      const xEnd = rotWidth - (cropRight / 100) * rotWidth;
      const yEnd = rotHeight - (cropBottom / 100) * rotHeight;

      const cropW = Math.max(50, xEnd - xStart);
      const cropH = Math.max(50, yEnd - yStart);

      // Target sizing downscale to max 1200px width
      const MAX_WIDTH = 1200;
      let finalW = cropW;
      let finalH = cropH;
      if (finalW > MAX_WIDTH) {
        finalH = Math.round((finalH * MAX_WIDTH) / finalW);
        finalW = MAX_WIDTH;
      }

      const destCanvas = document.createElement('canvas');
      destCanvas.width = finalW;
      destCanvas.height = finalH;
      const destCtx = destCanvas.getContext('2d');
      if (!destCtx) {
        setCompressing(false);
        return;
      }

      destCtx.drawImage(rotCanvas, xStart, yStart, cropW, cropH, 0, 0, finalW, finalH);

      const webpDataUrl = destCanvas.toDataURL('image/webp', 0.85);
      setImageFile(webpDataUrl);
      setOriginalImage(srcToUse); // Save source image for successive edits
      setCompressing(false);
      addToast('success', 'Enquadramento Efetuado', 'A imagem foi rotacionada, cortada e comprimida com sucesso.');
    };
    img.src = srcToUse;
  };

  // Simulation of speech dictation (Preloaded technical rough scripts)
  const roughSpeechPresets = [
    "cabeamento na rodovia sul de caxias o poste tá meio inclinado e o supervisor falou pra esticar bem de novo",
    "emenda na cdo feita na altura com cinto de segurança no poste 12 a atenuação deu ótima",
    "isolamento de área completo com cones na pista e sinalização conforme norma",
    "ensaios de aterramento terminados deu dois vírgula quatro ohms no poste principal com terrômetro digital",
    "equipe de campo finalizou a limpeza da área de vistoria tudo ok"
  ];

  const handleSimulateDictation = () => {
    const randomPreset = roughSpeechPresets[Math.floor(Math.random() * roughSpeechPresets.length)];
    setIsRecording(true);
    let i = 0;
    setInputText("");
    
    const interval = setInterval(() => {
      setInputText(prev => prev + " " + randomPreset.split(" ")[i]);
      i++;
      if (i >= randomPreset.split(" ").length) {
        clearInterval(interval);
        setIsRecording(false);
      }
    }, 150);
  };

  // Image upload and client-side compression (Canvas API) - Flow B
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCompressing(true);
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        // Resize down to max 1200px width (Flow B requirement)
        const MAX_WIDTH = 1200;
        if (width > MAX_WIDTH) {
          height = Math.round((height * MAX_WIDTH) / width);
          width = MAX_WIDTH;
        }

        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          // Exporting as WebP compressed format under 800KB (Decision 1-A)
          const webpDataUrl = canvas.toDataURL('image/webp', 0.85);
          setImageFile(webpDataUrl);
          setOriginalImage(event.target?.result as string); // Save original raw uncompressed image
          addToast('success', 'Imagem Processada', 'Foto de campo convertida para WebP e comprimida sob 800KB para preservação de dados.');
        }
        setCompressing(false);
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  async function handleSaveStep() {
    // Save locally via API PUT
    if (forceCheckboxes && (!checkbox1 || !checkbox2 || !checkbox3)) {
      addToast('warning', 'Garantia de Qualidade de Dados', 'Sinalize todos os itens de checklist do Guard antes de salvar falas curtas.');
      return;
    }

    try {
      const updatedSteps = activeDossier.dossier_steps.map(step => {
        if (step.step_index === currentStepIdx) {
          return {
            ...step,
            transcribed_text: inputText,
            image_url: imageFile || undefined,
            local_especifico: localEspecifico || undefined,
            created_at: new Date().toISOString()
          };
        }
        return step;
      });

      const updatedDossier = {
        ...activeDossier,
        km_cabeamento: kmCab,
        pontos_ancoragem: pontosAnc,
        resistencia_ohm: resOhm,
        nr35_atestada: nr35Checked,
        nr10_atestada: nr10Checked,
        data_inicio: dataInicio || undefined,
        data_fim: dataFim || undefined,
        dias_execucao: diasExec || undefined,
        dossier_steps: updatedSteps
      };

      // Real-time local state update (optimistic PWA feedback)
      onUpdateDossierLocal(updatedDossier);

      // Offline intercept
      if (!networkStatus) {
        const syncItem = {
          id: Math.random().toString(36).substring(2, 9),
          url: `/api/dossiers/${activeDossier.id}`,
          method: 'PUT',
          body: updatedDossier
        };
        updateSyncQueue([...offlineSyncQueue, syncItem]);
        
        addToast('success', 'Armazenado Offline', `Alterações da Etapa ${currentStepIdx} salvas no cache de contingência.`);
        
        setCheckbox1(false);
        setCheckbox2(false);
        setCheckbox3(false);
        if (currentStepIdx < 6) {
          setCurrentStepIdx(currentStepIdx + 1);
        } else {
          addToast('info', 'Ficha Técnica Completa', 'Todas as 6 etapas foram salvas localmente no PWA. Toque em SYNC quando recuperar o sinal.');
        }
        return;
      }

      // Online Save
      try {
        const res = await fetch(`/api/dossiers/${activeDossier.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updatedDossier)
        });
        
        const data = await res.json();
        if (res.ok) {
          await fetchDossiers();
          addToast('success', 'Dados de Campo Salvos', `Registro da Etapa ${currentStepIdx} sincronizado com sucesso.`);
          
          setCheckbox1(false);
          setCheckbox2(false);
          setCheckbox3(false);
          if (currentStepIdx < 6) {
            setCurrentStepIdx(currentStepIdx + 1);
          } else {
            addToast('success', 'Dossiê Concluído', 'Todas as 6 etapas técnicas sincronizadas com a retaguarda.');
          }
        } else {
          addToast('error', 'Falha ao Sincronizar', `Erro do servidor: ${data.error}. Registrado no cache local de contingência.`);
          const syncItem = {
            id: Math.random().toString(36).substring(2, 9),
            url: `/api/dossiers/${activeDossier.id}`,
            method: 'PUT',
            body: updatedDossier
          };
          updateSyncQueue([...offlineSyncQueue, syncItem]);
        }
      } catch (err) {
        console.warn("Server update failed, caching locally:", err);
        addToast('warning', 'Conexão Oscilando', 'Falha de rede ao transmitir. Registro salvo de forma segura no cache local do dispositivo.');
        const syncItem = {
          id: Math.random().toString(36).substring(2, 9),
          url: `/api/dossiers/${activeDossier.id}`,
          method: 'PUT',
          body: updatedDossier
        };
        updateSyncQueue([...offlineSyncQueue, syncItem]);
        
        setCheckbox1(false);
        setCheckbox2(false);
        setCheckbox3(false);
        if (currentStepIdx < 6) {
          setCurrentStepIdx(currentStepIdx + 1);
        }
      }
    } catch (err: any) {
      console.error("Save step outer error:", err);
      addToast('error', 'Falha Operacional', `Erro crítico na serialização local: ${err.message || err}`);
    }
  };

  const handleProcessWithGemini = async () => {
    if (!networkStatus) {
      addToast('warning', 'IA Requer Conectividade', 'A consolidação semântica por Inteligência Artificial necessita de sinal de dados ativo.');
      return;
    }

    let syncToastId = '';
    try {
      setProcessingIA(true);
      syncToastId = addToast('sync', 'Processando IA (Gemini)', 'Refinando descrições técnicas de campo e consolidando narrativas corporativas...', 0);
      
      const updatedDossier = {
        ...activeDossier,
        km_cabeamento: kmCab,
        pontos_ancoragem: pontosAnc,
        resistencia_ohm: resOhm,
        nr35_atestada: nr35Checked,
        nr10_atestada: nr10Checked
      };

      await fetch(`/api/dossiers/${activeDossier.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedDossier)
      });

      const res = await fetch('/api/gemini/process', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dossier_id: activeDossier.id })
      });

      const data = await res.json();
      
      // Clear active loading sync toast
      if (syncToastId) removeToast(syncToastId);

      if (!res.ok) {
        addToast('error', 'Falha Semântica', `Erro na resposta da inteligência: ${data.error || 'Timeout de processamento'}`);
        return;
      }

      await fetchDossiers();

      if (data.has_alerts) {
        addToast('warning', 'Bloqueio de Conformidade', 'Alerta de Compliance: Termo impróprio de órgãos de classe detectado! Bloqueado para auditoria de retaguarda.');
      } else {
        addToast('success', 'Relatório Consolidado', 'IA refinou, formatou e consolidou o Dossiê Técnico com sucesso!');
      }
    } catch (err: any) {
      console.error(err);
      if (syncToastId) removeToast(syncToastId);
      addToast('error', 'Falha Semântica', 'Timeout de processamento nos subsistemas do Gemini RSA. Sincronização em segundo plano ativa.');
    } finally {
      setProcessingIA(false);
    }
  };

  const activeStep = activeDossier?.dossier_steps?.find(s => s.step_index === currentStepIdx);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1">
      {/* Sidebar: Checklist Navigation */}
      <div className="lg:col-span-4 flex flex-col gap-4">
        
        {/* Selector of active OS/dossiers */}
        <div className="liquid-glass p-4 rounded-xl border border-white/10 flex flex-col gap-2">
          <label className="text-[10px] font-mono uppercase text-brand-cyan">Ordem de Serviço (OS)</label>
          <select
            value={activeDossier?.id || ''}
            onChange={(e) => setSelectedDossierId(e.target.value)}
            className="w-full bg-brand-navy/60 border border-white/20 rounded-lg py-2 px-3 text-xs text-brand-offwhite focus:outline-none focus:border-brand-cyan"
          >
            {dossiers.map(d => (
              <option key={d.id} value={d.id} className="bg-brand-navy">
                {d.client_name} - {d.location_city} ({d.location_uf})
              </option>
            ))}
          </select>
          <div className="flex justify-between items-center text-[10px] text-brand-muted mt-1">
            <span className="font-mono">STATUS ATUAL:</span>
            <span className={`px-1.5 py-0.5 rounded font-mono font-bold text-[9px] uppercase ${
              activeDossier?.status === 'publicado'
                ? 'bg-brand-cyan/20 text-brand-cyan border border-brand-cyan/40'
                : activeDossier?.status === 'pendente_revisao'
                ? 'bg-brand-orange/20 text-brand-orange border border-brand-orange/40'
                : 'bg-white/10 text-brand-offwhite/70 border border-white/20'
            }`}>
              {activeDossier?.status}
            </span>
          </div>
        </div>

        {/* Offline Backup and Share Module */}
        <div className="liquid-glass p-4 rounded-xl border border-white/10 flex flex-col gap-3">
          <div className="flex items-center gap-2 pb-1.5 border-b border-white/5">
            <QrCode className="w-4 h-4 text-brand-cyan" />
            <h4 className="text-xs font-display font-bold text-brand-offwhite uppercase tracking-wider">Sincronismo & Backup</h4>
          </div>
          <p className="text-[10px] text-brand-muted leading-relaxed">
            Sincronize ou salve a fila offline ({offlineSyncQueue.length} itens pendentes) em áreas com blackout total de conectividade.
          </p>
          
          <div className="grid grid-cols-2 gap-2 mt-1">
            <button
              onClick={handleExportBackup}
              className="flex items-center justify-center gap-1.5 bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-mono uppercase py-2 px-1 rounded-lg transition-all cursor-pointer text-brand-offwhite"
            >
              <Download className="w-3 h-3 text-brand-cyan" /> Exportar JSON
            </button>
            <button
              onClick={handleGenerateQrSync}
              disabled={offlineSyncQueue.length === 0}
              className="flex items-center justify-center gap-1.5 bg-brand-cyan/15 hover:bg-brand-cyan/25 disabled:opacity-40 disabled:hover:bg-brand-cyan/15 border border-brand-cyan/30 text-[10px] font-mono uppercase py-2 px-1 rounded-lg transition-all cursor-pointer text-brand-cyan font-bold"
            >
              <QrCode className="w-3 h-3" /> QR Sincronizar
            </button>
          </div>

          {/* Import JSON area */}
          <div className="border border-dashed border-white/15 hover:border-brand-cyan/40 rounded-lg p-2 text-center bg-white/5 relative transition-all">
            <Upload className="w-3.5 h-3.5 text-brand-cyan/60 mx-auto mb-1" />
            <span className="text-[9px] font-mono text-brand-muted uppercase block">Importar Arquivo Backup</span>
            <input
              type="file"
              accept=".json"
              onChange={handleImportBackup}
              className="absolute inset-0 opacity-0 cursor-pointer"
            />
          </div>
        </div>

        {/* Geolocation & Tactical Anchor Tracking Radar Card (Decision 2-B / GPS Anchor tracking) */}
        <div className="liquid-glass p-4 rounded-xl border border-white/10 flex flex-col gap-3">
          <div className="flex items-center justify-between pb-1.5 border-b border-white/5">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-brand-cyan animate-[spin_10s_linear_infinite]" />
              <h4 className="text-xs font-display font-bold text-brand-offwhite uppercase tracking-wider">Radar de Ancoragem</h4>
            </div>
            <button
              onClick={() => setTracking(!tracking)}
              className={`px-2 py-0.5 rounded text-[8px] font-mono uppercase font-bold transition-all ${
                tracking
                  ? 'bg-brand-cyan/20 text-brand-cyan border border-brand-cyan/40 animate-pulse'
                  : 'bg-white/5 border border-white/10 text-brand-muted hover:text-brand-offwhite'
              }`}
            >
              {tracking ? "Ativo" : "Iniciar GPS"}
            </button>
          </div>

          {tracking ? (
            <div className="flex flex-col gap-3">
              {/* Tactical Radar Screen (SVG Vector Layout) */}
              <div className="relative w-full aspect-square max-w-[180px] mx-auto bg-black/40 rounded-full border border-brand-cyan/20 overflow-hidden flex items-center justify-center shadow-[inset_0_0_12px_rgba(56,214,200,0.15)]">
                {/* Radar sweep lines */}
                <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100">
                  {/* Concentric rings */}
                  <circle cx="50" cy="50" r="15" fill="none" stroke="rgba(56, 214, 200, 0.15)" strokeWidth="0.5" />
                  <circle cx="50" cy="50" r="30" fill="none" stroke="rgba(56, 214, 200, 0.15)" strokeWidth="0.5" />
                  <circle cx="50" cy="50" r="45" fill="none" stroke="rgba(56, 214, 200, 0.15)" strokeWidth="0.5" strokeDasharray="2,2" />
                  
                  {/* Angle grid lines */}
                  <line x1="50" y1="5" x2="50" y2="95" stroke="rgba(56, 214, 200, 0.1)" strokeWidth="0.5" />
                  <line x1="5" y1="50" x2="95" y2="50" stroke="rgba(56, 214, 200, 0.1)" strokeWidth="0.5" />
                  
                  {/* Rotating Radar Pulse Sweep (CSS Rotate) */}
                  <line x1="50" y1="50" x2="50" y2="5" stroke="#38d6c8" strokeWidth="1" className="origin-[50px_50px] animate-[spin_4s_linear_infinite]" opacity="0.7" />

                  {/* Anchor Point Dot (Fixed near center, pulsing) */}
                  <circle cx="50" cy="50" r="3" fill="#38d6c8" className="animate-pulse" />
                  <circle cx="50" cy="50" r="6" fill="none" stroke="#38d6c8" strokeWidth="0.5" className="animate-[ping_2s_infinite]" />

                  {/* Technician Dot (Positioned based on offset) */}
                  <circle cx="38" cy="32" r="3" fill="#f47b20" />
                  {/* Dotted vector connector line representing proximity */}
                  <line x1="38" y1="32" x2="50" y2="50" stroke="rgba(244, 123, 32, 0.5)" strokeWidth="0.5" strokeDasharray="1,1" />
                </svg>

                {/* Inside details overlay */}
                <div className="absolute inset-x-0 bottom-2 text-center">
                  <span className="text-[7px] font-mono text-brand-cyan uppercase tracking-widest bg-black/60 px-1.5 py-0.5 rounded border border-brand-cyan/20">
                    Sinal de Campo: 3G/4G
                  </span>
                </div>
              </div>

              {/* Location Telemetry Info */}
              <div className="bg-white/5 border border-white/5 rounded-lg p-2.5 flex flex-col gap-1.5">
                <div className="flex justify-between items-center">
                  <span className="text-[8px] font-mono text-brand-muted uppercase">Ponto de Destino:</span>
                  <span className="text-[9px] font-mono text-brand-cyan font-bold uppercase">Ancoragem #{activeDossier?.id.substring(0,4).toUpperCase()}</span>
                </div>
                <div className="flex justify-between items-center pb-1 border-b border-white/5">
                  <span className="text-[8px] font-mono text-brand-muted uppercase">Proximidade Atual:</span>
                  <span className={`text-[11px] font-display font-bold uppercase ${anchorDistance && anchorDistance < 15 ? 'text-brand-cyan animate-pulse' : 'text-brand-orange font-medium'}`}>
                    {anchorDistance !== null ? `${anchorDistance} Metros` : 'Aferindo...'}
                  </span>
                </div>

                {geoCoords && (
                  <div className="grid grid-cols-2 gap-1.5 text-[8px] font-mono text-brand-muted pt-1">
                    <div>
                      <span className="block text-[7px] text-zinc-500 uppercase">COORD LATITUDE:</span>
                      <span className="font-bold text-brand-offwhite">{geoCoords.lat.toFixed(6)}</span>
                    </div>
                    <div>
                      <span className="block text-[7px] text-zinc-500 uppercase">COORD LONGITUDE:</span>
                      <span className="font-bold text-brand-offwhite">{geoCoords.lon.toFixed(6)}</span>
                    </div>
                  </div>
                )}

                {geoError && (
                  <p className="text-[7.5px] font-mono text-brand-orange uppercase leading-none mt-1 animate-pulse">
                    ⚠️ {geoError}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="text-center py-4 px-2 border border-dashed border-white/10 rounded-xl bg-white/5">
              <Navigation className="w-5 h-5 text-brand-cyan/40 mx-auto mb-1.5 animate-bounce" />
              <p className="text-[10px] text-brand-muted leading-relaxed">
                Rastreamento GPS desligado. Ative para aferir a distância real até o próximo ponto de ancoragem de fiação no Eixo Sul.
              </p>
              <button
                onClick={() => setTracking(true)}
                className="mt-3 w-full bg-brand-cyan/15 hover:bg-brand-cyan/25 border border-brand-cyan/30 hover:border-brand-cyan/50 text-brand-cyan font-bold text-[9px] font-mono uppercase py-2 px-3 rounded-lg transition-all cursor-pointer"
              >
                Ativar Rastreio GPS
              </button>
            </div>
          )}
        </div>

        {/* Vertical PWA wizard steps */}
        <div className="liquid-glass p-4 rounded-xl border border-white/10 flex-1 flex flex-col gap-2">
          <div className="flex items-center gap-2 pb-2 border-b border-white/10">
            <Smartphone className="w-4 h-4 text-brand-cyan" />
            <h3 className="text-xs font-mono uppercase text-brand-cyan font-bold">Roteiro Impositivo (PWA)</h3>
          </div>
          <div className="flex flex-col gap-2.5 mt-3 flex-1 overflow-y-auto">
            {activeDossier?.dossier_steps?.map(step => {
              const isActive = currentStepIdx === step.step_index;
              const isCompleted = !!step.transcribed_text;
              return (
                <button
                  key={step.id}
                  onClick={() => setCurrentStepIdx(step.step_index)}
                  className={`sidebar-step flex items-center justify-between p-3 rounded-lg border text-left transition-all ${
                    isActive
                      ? 'active border-brand-cyan/40 text-brand-cyan font-bold shadow-lg'
                      : 'bg-white/5 border-white/10 hover:bg-white/10 text-brand-offwhite/80'
                  } ${isCompleted ? 'completed' : ''}`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className={`step-circle w-5 h-5 rounded-full flex items-center justify-center font-mono text-xs font-bold transition-all ${
                      isActive
                        ? 'bg-brand-cyan text-brand-navy'
                        : isCompleted
                        ? 'bg-white/20 text-brand-offwhite'
                        : 'bg-white/5 text-brand-muted'
                    }`}>
                      {step.step_index}
                    </span>
                    <div>
                      <p className="text-[11px] font-display font-medium line-clamp-1">{step.step_title}</p>
                      <p className="text-[9px] text-brand-muted font-mono">
                        {isCompleted ? "CAPTURADO" : "PENDENTE"}
                      </p>
                    </div>
                  </div>
                  {isCompleted && (
                    <CheckCircle className="w-3.5 h-3.5 text-brand-cyan" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Core metrics panel */}
          <div className="pt-3 border-t border-white/10 mt-2 flex flex-col gap-2">
            <h4 className="text-[10px] font-mono text-brand-muted uppercase">Métricas Reais de Campo</h4>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[8px] font-mono text-brand-muted block uppercase">Cabos (km)</label>
                <input
                  type="number"
                  min="0"
                  value={kmCab || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '') { setKmCab(0); return; }
                    const num = Number(val);
                    if (num >= 0) setKmCab(num);
                  }}
                  className="w-full bg-white/5 border border-white/20 rounded py-1 px-1.5 text-xs text-brand-offwhite text-center focus:outline-none focus:border-brand-cyan"
                />
              </div>
              <div>
                <label className="text-[8px] font-mono text-brand-muted block uppercase">Ancoragens</label>
                <input
                  type="number"
                  min="0"
                  value={pontosAnc || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '') { setPontosAnc(0); return; }
                    const num = Number(val);
                    if (num >= 0) setPontosAnc(num);
                  }}
                  className="w-full bg-white/5 border border-white/20 rounded py-1 px-1.5 text-xs text-brand-offwhite text-center focus:outline-none focus:border-brand-cyan"
                />
              </div>
              <div className="relative">
                <label className={`text-[8px] font-mono block uppercase ${resOhm > 10 ? 'text-brand-orange font-bold animate-pulse' : 'text-brand-muted'}`}>
                  {resOhm > 10 ? '⚠️ Terra (ohm)' : 'Terra (ohm)'}
                </label>
                <input
                  type="number"
                  min="0"
                  value={resOhm || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '') { setResOhm(0); return; }
                    const num = Number(val);
                    if (num >= 0) setResOhm(num);
                  }}
                  className={`w-full bg-white/5 border rounded py-1 px-1.5 text-xs text-center focus:outline-none transition-all ${
                    resOhm > 10
                      ? 'border-brand-orange shadow-[0_0_8px_rgba(244,123,32,0.4)] text-brand-orange'
                      : 'border-white/20 text-brand-offwhite focus:border-brand-cyan'
                  }`}
                />
                {resOhm > 10 && (
                  <p className="text-[7px] text-brand-orange font-mono uppercase mt-0.5 font-bold tracking-tight text-center leading-none">
                    Crítico &gt; 10Ω
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 mt-2">
              <div>
                <label className="text-[8px] font-mono text-brand-muted block uppercase">Data Início</label>
                <input
                  type="text"
                  placeholder="Ex: 09/07/2026"
                  value={dataInicio}
                  onChange={(e) => setDataInicio(e.target.value)}
                  className="w-full bg-white/5 border border-white/20 rounded py-1 px-1.5 text-xs text-brand-offwhite text-center focus:outline-none focus:border-brand-cyan font-mono"
                />
              </div>
              <div>
                <label className="text-[8px] font-mono text-brand-muted block uppercase">Data Fim</label>
                <input
                  type="text"
                  placeholder="Ex: 10/07/2026"
                  value={dataFim}
                  onChange={(e) => setDataFim(e.target.value)}
                  className="w-full bg-white/5 border border-white/20 rounded py-1 px-1.5 text-xs text-brand-offwhite text-center focus:outline-none focus:border-brand-cyan font-mono"
                />
              </div>
              <div>
                <label className="text-[8px] font-mono text-brand-muted block uppercase">Dias Execução</label>
                <input
                  type="number"
                  min="1"
                  value={diasExec || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '') { setDiasExec(1); return; }
                    const num = Number(val);
                    if (num >= 1) setDiasExec(num);
                  }}
                  className="w-full bg-white/5 border border-white/20 rounded py-1 px-1.5 text-xs text-brand-offwhite text-center focus:outline-none focus:border-brand-cyan"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Panel: Active Step Form */}
      <div className="lg:col-span-8 flex flex-col gap-6">
        
        {/* Dynamic Warning for Sandbox Offline / volatile Cache */}
        <div className="bg-brand-cyan/5 border border-brand-cyan/20 p-3 rounded-lg flex items-center justify-between text-xs text-brand-cyan">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-brand-cyan animate-pulse" />
            <span className="font-mono uppercase text-[10px]">CACHE DE RESILIÊNCIA: LOCAL / IN-MEMORY ATIVO (100% OFFLINE-FIRST)</span>
          </div>
          <span className="text-[9px] bg-brand-cyan/10 border border-brand-cyan/25 text-brand-cyan px-1.5 py-0.5 rounded font-mono">PWA OK</span>
        </div>

        <motion.div
          key={currentStepIdx}
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          className="liquid-glass p-6 rounded-2xl border border-white/10 flex-1 flex flex-col gap-6 relative"
        >
          
          {/* Step header */}
          <div className="flex justify-between items-start pb-4 border-b border-white/10">
            <div>
              <span className="text-[10px] font-mono uppercase text-brand-cyan tracking-wider">ETAPA {currentStepIdx} DE 6</span>
              <h2 className="text-xl font-display font-bold text-brand-offwhite mt-1">{activeStep?.step_title}</h2>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-brand-cyan rounded-full animate-ping" />
              <span className="text-xs text-brand-cyan font-mono font-bold uppercase tracking-wider">CAMPO</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 flex-1">
            {/* Left side: Voice captures and text dictation */}
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <div className="flex justify-between items-center">
                  <label className="text-[10px] font-mono uppercase text-brand-muted">Relato Falado / Escrito do Técnico</label>
                  <span className="text-[8px] font-mono text-brand-orange uppercase">PROIBIDO TERMOS REGULATÓRIOS (ENGENHARIA/CREA)</span>
                </div>
                
                {/* Simulated Audio/Speech Panel */}
                <div className="bg-white/5 border border-white/15 p-3 rounded-xl flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <button
                      onClick={handleSimulateDictation}
                      disabled={isRecording}
                      className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${
                        isRecording
                          ? 'bg-brand-orange text-brand-navy'
                          : 'bg-brand-cyan/10 hover:bg-brand-cyan/20 text-brand-cyan border border-brand-cyan/30'
                      }`}
                    >
                      {isRecording ? <MicOff className="w-4 h-4 animate-pulse" /> : <Mic className="w-4 h-4" />}
                    </button>
                    <div>
                      <p className="text-xs font-display font-bold">Ditado Tático por Voz</p>
                      <p className="text-[9px] text-brand-muted font-mono uppercase">
                        {isRecording ? "GRAVANDO MICRO-ÁUDIO..." : "CLIQUE PARA SIMULAR TRANSCRIÇÃO DE VOZ"}
                      </p>
                    </div>
                  </div>
                  {isRecording && (
                    <div className="flex gap-0.5 items-end h-3">
                      <div className="w-0.5 bg-brand-orange h-2 animate-[bounce_0.6s_infinite_0s]" />
                      <div className="w-0.5 bg-brand-orange h-3 animate-[bounce_0.6s_infinite_0.15s]" />
                      <div className="w-0.5 bg-brand-orange h-1 animate-[bounce_0.6s_infinite_0.3s]" />
                      <div className="w-0.5 bg-brand-orange h-2.5 animate-[bounce_0.6s_infinite_0.45s]" />
                    </div>
                  )}
                </div>

                <textarea
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Relate os detalhes técnicos desta etapa de campo... (Ex: 'Fixação de postes e emendas de fibra...')"
                  className="w-full bg-brand-navy/80 border border-white/20 rounded-xl py-3 px-4 text-xs text-brand-offwhite h-24 focus:outline-none focus:border-brand-cyan font-sans"
                />

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-mono uppercase text-brand-muted">Local Específico de Campo (ex: Poste 42, Torre Leste)</label>
                  <input
                    type="text"
                    value={localEspecifico}
                    onChange={(e) => setLocalEspecifico(e.target.value)}
                    placeholder="Ex: Poste 42 / Torre Leste..."
                    className="w-full bg-brand-navy/80 border border-white/20 rounded-lg py-2.5 px-3.5 text-xs text-brand-offwhite focus:outline-none focus:border-brand-cyan font-sans"
                  />
                </div>
              </div>

              {/* Guard Against Weak Data (Decision 2-C) */}
              <AnimatePresence>
                {forceCheckboxes && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="p-3 bg-brand-orange/10 border border-brand-orange/30 rounded-xl flex flex-col gap-2 text-xs"
                  >
                    <div className="flex items-center gap-1.5 text-brand-orange font-bold font-mono text-[10px] uppercase">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Intercepção: Relato Curto / Fraco Detectado
                    </div>
                    <p className="text-[10px] text-brand-offwhite/80">
                      O relato possui menos de 15 caracteres. O preenchimento dos 3 checkboxes de conformidade operacional abaixo é **IMPOSITIVO** para continuar:
                    </p>
                    <div className="flex flex-col gap-1.5 mt-1 font-sans text-[10px]">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checkbox1}
                          onChange={(e) => setCheckbox1(e.target.checked)}
                          className="rounded text-brand-orange focus:ring-brand-orange bg-brand-navy border-white/20"
                        />
                        <span>Confirmo alinhamento mecânico físico adequado</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checkbox2}
                          onChange={(e) => setCheckbox2(e.target.checked)}
                          className="rounded text-brand-orange focus:ring-brand-orange bg-brand-navy border-white/20"
                        />
                        <span>Garanto ancoragem estável em conformidade</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checkbox3}
                          onChange={(e) => setCheckbox3(e.target.checked)}
                          className="rounded text-brand-orange focus:ring-brand-orange bg-brand-navy border-white/20"
                        />
                        <span>Certifico área sinalizada e equipe resguardada</span>
                      </label>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Legal Badges manually triggered in Steps 4 and 5 (Decision 3-B) */}
              {currentStepIdx === 4 && (
                <div className="p-3 bg-brand-cyan/10 border border-brand-cyan/30 rounded-xl flex flex-col gap-2 text-xs">
                  <div className="flex items-center gap-1.5 text-brand-cyan font-bold font-mono text-[10px] uppercase">
                    <CheckSquare className="w-3.5 h-3.5" />
                    Auditoria de Conformidade Trabalho em Altura
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer mt-1 font-sans text-[10px]">
                    <input
                      type="checkbox"
                      checked={nr35Checked}
                      onChange={(e) => setNr35Checked(e.target.checked)}
                      className="rounded text-brand-cyan focus:ring-brand-cyan bg-brand-navy border-white/20"
                    />
                    <span className="font-bold text-brand-cyan">Selo NR-35: Atestar ancoragem e segurança em altura</span>
                  </label>
                </div>
              )}

              {currentStepIdx === 5 && (
                <div className="p-3 bg-brand-cyan/10 border border-brand-cyan/30 rounded-xl flex flex-col gap-2 text-xs">
                  <div className="flex items-center gap-1.5 text-brand-cyan font-bold font-mono text-[10px] uppercase">
                    <CheckSquare className="w-3.5 h-3.5" />
                    Auditoria de Conformidade Elétrica / Aterramento
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer mt-1 font-sans text-[10px]">
                    <input
                      type="checkbox"
                      checked={nr10Checked}
                      onChange={(e) => setNr10Checked(e.target.checked)}
                      className="rounded text-brand-cyan focus:ring-brand-cyan bg-brand-navy border-white/20"
                    />
                    <span className="font-bold text-brand-cyan">Selo NR-10: Atestar isolamento e ensaio de aterramento</span>
                  </label>
                </div>
              )}

              {/* Hands-Free Voice Command System (Experimental Web Speech API) */}
              <div className="bg-brand-navy/60 border border-white/10 rounded-xl p-4 flex flex-col gap-3 relative overflow-hidden">
                <div className="absolute top-0 left-0 w-1.5 h-full bg-brand-cyan" />
                <div className="flex justify-between items-center pb-2 border-b border-white/5">
                  <div className="flex items-center gap-2">
                    <Mic className={`w-3.5 h-3.5 ${handsFreeActive ? 'text-brand-cyan animate-pulse' : 'text-brand-muted'}`} />
                    <h4 className="text-xs font-display font-bold text-brand-offwhite uppercase tracking-wider">🎙️ Controle de Voz Hands-Free</h4>
                  </div>
                  <button
                    onClick={() => setHandsFreeActive(!handsFreeActive)}
                    className={`text-[9px] font-mono font-bold uppercase px-2.5 py-1 rounded transition-all cursor-pointer ${
                      handsFreeActive 
                        ? 'bg-brand-cyan text-brand-navy border border-brand-cyan shadow-[0_0_12px_rgba(56,214,200,0.3)]' 
                        : 'bg-white/5 border border-white/10 text-brand-muted hover:text-brand-offwhite hover:bg-white/10'
                    }`}
                  >
                    {handsFreeActive ? 'ATIVADO' : 'DESATIVADO'}
                  </button>
                </div>

                {handsFreeActive ? (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between bg-white/5 p-2 rounded-lg border border-brand-cyan/20">
                      <div className="flex items-center gap-2">
                        {voiceStatus === 'listening' && (
                          <div className="relative flex items-center justify-center w-5 h-5">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-cyan opacity-40" />
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-brand-cyan" />
                          </div>
                        )}
                        {voiceStatus === 'matched' && (
                          <span className="w-2.5 h-2.5 bg-green-400 rounded-full animate-bounce" />
                        )}
                        {voiceStatus === 'unrecognized' && (
                          <span className="w-2.5 h-2.5 bg-brand-orange rounded-full animate-pulse" />
                        )}
                        <span className="text-[10px] font-mono text-brand-cyan">
                          {voiceStatus === 'listening' ? 'ESCUTANDO CAMPO...' : 
                           voiceStatus === 'matched' ? 'COMANDO ENVIADO!' : 
                           'SINAL AGUARDANDO...'}
                        </span>
                      </div>
                      
                      {/* Animated wave */}
                      <div className="flex gap-0.5 items-end h-3">
                        <div className={`w-0.5 bg-brand-cyan rounded-full transition-all duration-150 ${voiceStatus === 'listening' ? 'h-3 animate-[pulse_0.4s_infinite]' : 'h-1'}`} />
                        <div className={`w-0.5 bg-brand-cyan rounded-full transition-all duration-150 ${voiceStatus === 'listening' ? 'h-5 animate-[pulse_0.3s_infinite_0.1s]' : 'h-1'}`} />
                        <div className={`w-0.5 bg-brand-cyan rounded-full transition-all duration-150 ${voiceStatus === 'listening' ? 'h-2 animate-[pulse_0.5s_infinite_0.2s]' : 'h-1'}`} />
                      </div>
                    </div>

                    <p className="text-[9px] text-brand-muted leading-relaxed">
                      Fale claramente no microfone para acionar de forma mãos-livres (múltiplas tentativas integradas):
                    </p>

                    {/* Simulation buttons */}
                    <div className="grid grid-cols-3 gap-1.5 mt-1">
                      <button
                        onClick={() => processVoiceCommand('salvar')}
                        className="flex flex-col items-center justify-center bg-white/5 border border-white/10 p-1.5 rounded hover:bg-brand-cyan/15 hover:border-brand-cyan/30 text-center transition-all cursor-pointer"
                      >
                        <span className="text-[8px] font-mono text-brand-muted">SIMULAR</span>
                        <span className="text-[10px] font-bold text-brand-offwhite">{"\"Salvar\""}</span>
                      </button>
                      <button
                        onClick={() => processVoiceCommand('avançar')}
                        className="flex flex-col items-center justify-center bg-white/5 border border-white/10 p-1.5 rounded hover:bg-brand-cyan/15 hover:border-brand-cyan/30 text-center transition-all cursor-pointer"
                      >
                        <span className="text-[8px] font-mono text-brand-muted">SIMULAR</span>
                        <span className="text-[10px] font-bold text-brand-offwhite">{"\"Avançar\""}</span>
                      </button>
                      <button
                        onClick={() => processVoiceCommand('segurança')}
                        className="flex flex-col items-center justify-center bg-white/5 border border-white/10 p-1.5 rounded hover:bg-brand-cyan/15 hover:border-brand-cyan/30 text-center transition-all cursor-pointer"
                      >
                        <span className="text-[8px] font-mono text-brand-muted">SIMULAR</span>
                        <span className="text-[10px] font-bold text-brand-offwhite">{"\"NR-35\""}</span>
                      </button>
                    </div>

                    {lastCommand && (
                      <div className="text-[9px] font-mono bg-brand-cyan/10 border border-brand-cyan/20 rounded px-2 py-1 text-center text-brand-cyan mt-1">
                        ÚLTIMO COMANDO: <span className="font-bold uppercase">{"\"" + lastCommand + "\""}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-[10px] text-brand-muted leading-relaxed">
                    Ative para disparar salvamentos táticos, avançar telas ou marcar selos NR-35 sem tirar as mãos das ferramentas de campo.
                  </p>
                )}
              </div>
            </div>

            {/* Right side: Camera / picture uploads */}
            <div className="flex flex-col gap-4">
              <label className="text-[10px] font-mono uppercase text-brand-muted">Registro Fotográfico Técnico</label>
              
              {isEditingImage ? (
                <div className="border border-brand-cyan/20 bg-brand-navy/80 rounded-2xl p-4 flex flex-col gap-4">
                  <div className="flex justify-between items-center pb-2 border-b border-white/5">
                    <div className="flex items-center gap-1.5 text-brand-cyan font-mono text-[10px] uppercase font-bold">
                      <Crop className="w-3.5 h-3.5" />
                      Ferramenta de Enquadramento
                    </div>
                    <button
                      onClick={() => {
                        setIsEditingImage(false);
                        setRotation(0);
                        setCropLeft(0);
                        setCropRight(0);
                        setCropTop(0);
                        setCropBottom(0);
                      }}
                      className="text-[9px] font-mono text-brand-muted hover:text-brand-offwhite uppercase cursor-pointer"
                    >
                      Cancelar ✕
                    </button>
                  </div>

                  {/* Relative Preview Container */}
                  <div className="relative border border-white/10 rounded-xl overflow-hidden aspect-video bg-black/40 flex items-center justify-center">
                    {/* The image itself rotated based on state */}
                    <img
                      src={originalImage || imageFile || ''}
                      alt="Preview Original"
                      className="max-h-full max-w-full object-contain transition-transform duration-200"
                      style={{ transform: `rotate(${rotation}deg)` }}
                    />

                    {/* Translucent crop margins overlay */}
                    <div className="absolute top-0 left-0 right-0 pointer-events-none" style={{ height: `${cropTop}%`, backgroundColor: 'rgba(0,0,0,0.6)' }} />
                    <div className="absolute bottom-0 left-0 right-0 pointer-events-none" style={{ height: `${cropBottom}%`, backgroundColor: 'rgba(0,0,0,0.6)' }} />
                    <div className="absolute top-0 bottom-0 left-0 pointer-events-none" style={{ top: `${cropTop}%`, bottom: `${cropBottom}%`, width: `${cropLeft}%`, backgroundColor: 'rgba(0,0,0,0.6)' }} />
                    <div className="absolute top-0 bottom-0 right-0 pointer-events-none" style={{ top: `${cropTop}%`, bottom: `${cropBottom}%`, width: `${cropRight}%`, backgroundColor: 'rgba(0,0,0,0.6)' }} />

                    {/* Central dotted bounding box highlighting active crop */}
                    <div
                      className="absolute border-2 border-dashed border-brand-cyan/60 pointer-events-none"
                      style={{
                        top: `${cropTop}%`,
                        bottom: `${cropBottom}%`,
                        left: `${cropLeft}%`,
                        right: `${cropRight}%`
                      }}
                    />
                  </div>

                  {/* Controls Grid */}
                  <div className="flex flex-col gap-3 text-xs">
                    {/* Rotate button */}
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase text-brand-muted">Girar imagem</span>
                      <button
                        onClick={() => setRotation(r => (r + 90) % 360)}
                        className="flex items-center gap-1.5 bg-brand-cyan/10 hover:bg-brand-cyan text-brand-cyan hover:text-brand-navy border border-brand-cyan/30 py-1.5 px-3 rounded font-mono text-[10px] uppercase transition-all cursor-pointer"
                      >
                        <RotateCw className="w-3.5 h-3.5" /> Rotacionar 90° ({rotation}°)
                      </button>
                    </div>

                    {/* Crop Margins Sliders */}
                    <div className="flex flex-col gap-1.5 bg-white/5 p-3 rounded-lg border border-white/5">
                      <div className="flex justify-between items-center pb-1 border-b border-white/5 mb-1">
                        <span className="text-[9px] font-mono uppercase text-brand-cyan font-bold">Mapeamento de Corte (%)</span>
                        <button
                          onClick={() => {
                            setCropLeft(0);
                            setCropRight(0);
                            setCropTop(0);
                            setCropBottom(0);
                          }}
                          className="text-[8px] font-mono uppercase text-brand-muted hover:text-brand-cyan cursor-pointer"
                        >
                          Zerar Margens
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[10px] font-mono">
                        <div className="flex flex-col gap-1">
                          <div className="flex justify-between">
                            <span>Superior:</span>
                            <span className="text-brand-cyan">{cropTop}%</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="45"
                            value={cropTop}
                            onChange={(e) => setCropTop(Number(e.target.value))}
                            className="accent-brand-cyan cursor-pointer"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <div className="flex justify-between">
                            <span>Inferior:</span>
                            <span className="text-brand-cyan">{cropBottom}%</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="45"
                            value={cropBottom}
                            onChange={(e) => setCropBottom(Number(e.target.value))}
                            className="accent-brand-cyan cursor-pointer"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <div className="flex justify-between">
                            <span>Esquerda:</span>
                            <span className="text-brand-cyan">{cropLeft}%</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="45"
                            value={cropLeft}
                            onChange={(e) => setCropLeft(Number(e.target.value))}
                            className="accent-brand-cyan cursor-pointer"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <div className="flex justify-between">
                            <span>Direita:</span>
                            <span className="text-brand-cyan">{cropRight}%</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="45"
                            value={cropRight}
                            onChange={(e) => setCropRight(Number(e.target.value))}
                            className="accent-brand-cyan cursor-pointer"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="grid grid-cols-2 gap-2 mt-1">
                      <button
                        onClick={() => {
                          setIsEditingImage(false);
                          setRotation(0);
                          setCropLeft(0);
                          setCropRight(0);
                          setCropTop(0);
                          setCropBottom(0);
                        }}
                        className="bg-white/5 hover:bg-white/10 text-brand-offwhite border border-white/10 text-[10px] font-mono uppercase py-2 rounded transition-all cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        onClick={applyImageEdits}
                        className="bg-brand-cyan text-brand-navy hover:bg-brand-cyan/90 text-[10px] font-mono uppercase font-bold py-2 rounded transition-all cursor-pointer shadow-lg shadow-brand-cyan/20"
                      >
                        Salvar Ajustes
                      </button>
                    </div>
                  </div>
                </div>
              ) : compressing ? (
                <div className="border-2 border-dashed border-white/10 rounded-2xl flex-1 min-h-[220px] flex flex-col items-center justify-center gap-2 bg-white/5">
                  <RefreshCw className="w-6 h-6 text-brand-cyan animate-spin" />
                  <p className="text-[10px] font-mono uppercase text-brand-cyan">Processando compressão WebP local...</p>
                </div>
              ) : imageFile ? (
                <div className="border border-white/10 rounded-2xl flex-1 min-h-[220px] overflow-hidden relative group flex flex-col justify-between bg-white/5">
                  <div className="relative flex-1 min-h-[170px] aspect-video">
                    <img src={imageFile} alt="Registro Técnico" className="w-full h-full object-cover absolute inset-0" />
                  </div>
                  <div className="p-3 bg-brand-navy/95 border-t border-white/10 flex items-center justify-between gap-2">
                    <div className="flex flex-col">
                      <span className="text-[10px] font-bold text-brand-offwhite">Registro Ativo</span>
                      <span className="text-[8px] font-mono text-brand-cyan uppercase">WebP Otimizado &lt; 800KB</span>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => {
                          setOriginalImage(imageFile);
                          setIsEditingImage(true);
                        }}
                        className="bg-brand-cyan/20 hover:bg-brand-cyan hover:text-brand-navy text-brand-cyan text-[10px] font-mono uppercase px-2.5 py-1.5 rounded transition-all inline-flex items-center gap-1 cursor-pointer font-bold border border-brand-cyan/30"
                      >
                        <Crop className="w-3 h-3" /> Enquadrar
                      </button>
                      <button
                        onClick={() => {
                          setImageFile(null);
                          setOriginalImage(null);
                        }}
                        className="bg-brand-orange/20 hover:bg-brand-orange hover:text-brand-navy text-brand-orange text-[10px] font-mono uppercase px-2.5 py-1.5 rounded transition-all inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash className="w-3 h-3" /> Excluir
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="border-2 border-dashed border-white/15 hover:border-brand-cyan/40 rounded-2xl flex-1 min-h-[220px] flex flex-col items-center justify-center p-6 text-center bg-white/5 hover:bg-brand-cyan/5 transition-all relative">
                  <Upload className="w-8 h-8 text-brand-cyan/60 mb-2" />
                  <p className="text-xs font-display font-bold">Capturar ou Carregar Foto</p>
                  <p className="text-[10px] text-brand-muted mt-1 max-w-[200px]">
                    Carregue a foto do local. O sistema converterá para WebP 1200px automaticamente.
                  </p>
                  
                  {/* Preset photo simulator */}
                  <div className="mt-4 flex flex-col gap-1 w-full max-w-xs">
                    <p className="text-[8px] font-mono text-brand-muted uppercase">OU CARREGUE UM SIMULADOR DE ALTO CONTRASTE:</p>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        onClick={() => {
                          const url = `https://picsum.photos/seed/techfield${currentStepIdx}/1200/900`;
                          setImageFile(url);
                          setOriginalImage(url);
                        }}
                        className="text-[9px] font-mono uppercase bg-white/5 border border-white/10 py-1 rounded hover:bg-brand-cyan/20 hover:text-brand-cyan transition-all cursor-pointer"
                      >
                        Foto Técnica
                      </button>
                      <button
                        onClick={() => {
                          const url = `https://picsum.photos/seed/anchoring${currentStepIdx}/1200/900`;
                          setImageFile(url);
                          setOriginalImage(url);
                        }}
                        className="text-[9px] font-mono uppercase bg-white/5 border border-white/10 py-1 rounded hover:bg-brand-cyan/20 hover:text-brand-cyan transition-all cursor-pointer"
                      >
                        Foto Ancoragem
                      </button>
                    </div>
                  </div>
 
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Step action buttons */}
          <div className="pt-4 border-t border-white/10 flex justify-between items-center gap-4">
            <button
              onClick={() => {
                if (currentStepIdx > 1) setCurrentStepIdx(currentStepIdx - 1);
              }}
              disabled={currentStepIdx === 1}
              className="text-xs font-mono uppercase text-brand-offwhite/50 hover:text-brand-offwhite disabled:opacity-30 disabled:hover:text-brand-offwhite/50 px-3 py-1.5 transition-all"
            >
              Anterior
            </button>

            <div className="flex gap-2">
              {/* Trigger AI pipeline button */}
              <button
                onClick={handleProcessWithGemini}
                disabled={processingIA}
                className="bg-brand-cyan/20 hover:bg-brand-cyan hover:text-brand-navy border border-brand-cyan/40 hover:border-brand-cyan text-brand-cyan px-4 py-2 rounded-lg text-xs font-display font-bold transition-all inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {processingIA ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Processando IA...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    Consolidar Dossiê por IA
                  </>
                )}
              </button>

              <button
                onClick={handleSaveStep}
                className="bg-brand-cyan text-brand-navy hover:bg-brand-cyan/85 px-5 py-2 rounded-lg text-xs font-display font-bold shadow-lg shadow-brand-cyan/10 transition-all inline-flex items-center gap-1"
              >
                Salvar Etapa
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </motion.div>
      </div>

      {/* QR Code Sinc Modal */}
      <AnimatePresence>
        {showQrModal && (
          <div className="fixed inset-0 z-[9999] bg-brand-navy/90 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="max-w-sm w-full bg-brand-navy border border-brand-cyan/30 p-6 rounded-2xl flex flex-col items-center gap-4 text-center shadow-[0_0_50px_rgba(56,214,200,0.15)] relative"
            >
              <button
                onClick={() => setShowQrModal(false)}
                className="absolute top-4 right-4 text-brand-muted hover:text-brand-offwhite text-sm font-mono cursor-pointer"
              >
                ✕
              </button>
              <div className="w-10 h-10 bg-brand-cyan/10 border border-brand-cyan/30 rounded-full flex items-center justify-center text-brand-cyan">
                <QrCode className="w-5 h-5 animate-pulse" />
              </div>
              <div>
                <h3 className="text-sm font-display font-bold text-brand-offwhite uppercase tracking-wider">Sincronismo de Campo</h3>
                <p className="text-[10px] text-brand-muted mt-1 leading-normal">
                  Aponte a câmera de outro dispositivo RSA Infralink para sincronizar a fila offline instantaneamente.
                </p>
              </div>

              {qrCodeDataUrl ? (
                <div className="p-3 bg-white rounded-xl border-4 border-brand-cyan/40">
                  <img src={qrCodeDataUrl} alt="RSA Sync QR Code" className="w-60 h-60" />
                </div>
              ) : (
                <div className="w-60 h-60 bg-white/5 border border-dashed border-white/10 rounded-xl flex items-center justify-center">
                  <RefreshCw className="w-6 h-6 text-brand-cyan animate-spin" />
                </div>
              )}

              <div className="text-[9px] font-mono text-brand-cyan bg-brand-cyan/5 border border-brand-cyan/10 rounded px-2.5 py-1.5 w-full uppercase">
                Sinal de Retaguarda Integrado
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ==========================================
// PERSONA 2: DUBES DASHBOARD (SUPERVISOR VIEW)
// ==========================================
function AdminDashboardView({
  dossiers,
  fetchDossiers,
  setSelectedDossierId,
  setActiveTab,
  networkStatus,
  addToast,
  criticalAlerts = [],
  onAcknowledgeAlert,
  onDownloadPDF
}: {
  dossiers: Dossier[];
  fetchDossiers: () => Promise<void>;
  setSelectedDossierId: (id: string) => void;
  setActiveTab: (tab: 'campo' | 'dubes' | 'cliente') => void;
  networkStatus: boolean;
  addToast: (type: Toast['type'], title: string, message: string, duration?: number) => void;
  criticalAlerts?: { id: string; client: string; value: number; timestamp: string; acknowledged: boolean }[];
  onAcknowledgeAlert?: (id: string) => void;
  onDownloadPDF?: (d: Dossier) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  
  // Local edit states
  const [clientName, setClientName] = useState<string>('');
  const [city, setCity] = useState<string>('');
  const [uf, setUf] = useState<string>('RS');
  const [narrativeContext, setNarrativeContext] = useState<string>('');
  const [narrativeChallenge, setNarrativeChallenge] = useState<string>('');
  const [narrativeClosure, setNarrativeClosure] = useState<string>('');
  const [dataInicioAdmin, setDataInicioAdmin] = useState<string>('');
  const [dataFimAdmin, setDataFimAdmin] = useState<string>('');
  const [diasExecAdmin, setDiasExecAdmin] = useState<number>(1);
  const [publishing, setPublishing] = useState<boolean>(false);

  // Operational metrics for Donut Chart (PWA Backoffice telemetry)
  const countRascunho = useMemo(() => dossiers.filter(d => d.status === 'rascunho').length, [dossiers]);
  const countPendente = useMemo(() => dossiers.filter(d => d.status === 'pendente_revisao').length, [dossiers]);
  const countPublicado = useMemo(() => dossiers.filter(d => d.status === 'publicado').length, [dossiers]);
  const totalDossiers = useMemo(() => countRascunho + countPendente + countPublicado, [countRascunho, countPendente, countPublicado]);

  const r = 35;
  const circ = 2 * Math.PI * r; // ~219.91
  const pctRascunho = totalDossiers > 0 ? countRascunho / totalDossiers : 0;
  const pctPendente = totalDossiers > 0 ? countPendente / totalDossiers : 0;
  const pctPublicado = totalDossiers > 0 ? countPublicado / totalDossiers : 0;

  const dashRascunho = pctRascunho * circ;
  const dashPendente = pctPendente * circ;
  const dashPublicado = pctPublicado * circ;

  const offsetPublicado = 0;
  const offsetPendente = -dashPublicado;
  const offsetRascunho = -(dashPublicado + dashPendente);

  const startEditing = (d: Dossier) => {
    setEditingId(d.id);
    setClientName(d.client_name);
    setCity(d.location_city);
    setUf(d.location_uf);
    setNarrativeContext(d.contexto_narrativa || '');
    setNarrativeChallenge(d.desafio_narrativa || '');
    setNarrativeClosure(d.fechamento_tecnico || '');
    setDataInicioAdmin(d.data_inicio || '');
    setDataFimAdmin(d.data_fim || '');
    setDiasExecAdmin(d.dias_execucao || 1);
  };

  const handleSaveEdit = async () => {
    if (!editingId) return;

    if (!networkStatus) {
      addToast('warning', 'Conexão Requerida', 'Você precisa de conexão de rede ativa para salvar alterações editoriais no banco de dados.');
      return;
    }

    try {
      const original = dossiers.find(d => d.id === editingId);
      if (!original) return;

      const updated = {
        ...original,
        client_name: clientName,
        location_city: city,
        location_uf: uf,
        contexto_narrativa: narrativeContext,
        desafio_narrativa: narrativeChallenge,
        fechamento_tecnico: narrativeClosure,
        data_inicio: dataInicioAdmin || undefined,
        data_fim: dataFimAdmin || undefined,
        dias_execucao: diasExecAdmin || undefined
      };

      const res = await fetch(`/api/dossiers/${editingId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      });

      const data = await res.json();
      if (res.ok) {
        addToast('success', 'Relatório Salvo', 'As alterações editoriais foram armazenadas com sucesso no banco de dados.');
        setEditingId(null);
        await fetchDossiers();
      } else {
        addToast('error', 'Falha ao Salvar', `Erro do servidor: ${data.error}`);
      }
    } catch (err) {
      console.error(err);
      addToast('error', 'Erro de Transmissão', 'Falha técnica ao tentar salvar as alterações no banco de dados da RSA.');
    }
  };

  const handlePublish = async (d: Dossier) => {
    if (!networkStatus) {
      addToast('warning', 'Conexão Requerida', 'Você precisa de conexão de rede ativa para assinar e publicar este dossiê.');
      return;
    }

    try {
      setPublishing(true);
      const res = await fetch(`/api/dossiers/${d.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...d, status: 'publicado' })
      });

      const data = await res.json();
      if (res.ok) {
        addToast('success', 'Dossiê Publicado', 'O dossiê foi assinado, selado e publicado! O link comercial do cliente já está liberado.');
        await fetchDossiers();
        setSelectedDossierId(d.id);
        setActiveTab('cliente');
      } else {
        addToast('error', 'Bloqueio de Publicação', `Erro do servidor: ${data.error}`);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 flex-1">
      
      {/* Critical Ground Resistance Alerts Panel (Decision 4-A / Push Alerts) */}
      {criticalAlerts.filter(a => !a.acknowledged).length > 0 && (
        <div className="bg-brand-orange/10 border-2 border-brand-orange/40 rounded-2xl p-5 flex flex-col gap-3 shadow-[0_0_15px_rgba(244,123,32,0.15)] animate-[pulse_2.5s_infinite]">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-brand-orange animate-bounce" />
            <h3 className="text-sm font-display font-bold text-brand-orange uppercase tracking-wider">
              Painel de Alertas de Segurança Críticos (Resistência &gt; 10Ω)
            </h3>
            <span className="text-[9px] bg-brand-orange/20 text-brand-orange px-2 py-0.5 rounded-full font-mono font-bold uppercase animate-pulse">
              Ação Requerida do Supervisor
            </span>
          </div>
          <p className="text-xs text-brand-muted leading-relaxed">
            As seguintes Ordens de OS registraram resistência de aterramento fora dos limites regulatórios de campo (NR-10). O supervisor de telecomunicações deve auditar as medições e alinhar ações de mitigação imediata.
          </p>
          <div className="flex flex-col gap-2 mt-2">
            {criticalAlerts.filter(a => !a.acknowledged).map(alert => (
              <div key={alert.id} className="bg-brand-navy/60 border border-brand-orange/30 p-3 rounded-lg flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-display font-bold text-brand-offwhite">{alert.client}</span>
                    <span className="text-[8px] font-mono text-brand-orange bg-brand-orange/10 px-1.5 py-0.5 rounded">
                      VALOR: {alert.value} Ω
                    </span>
                  </div>
                  <span className="text-[9px] font-mono text-brand-muted uppercase">
                    Registrado às: {alert.timestamp} | ID: {alert.id.substring(0, 8)}
                  </span>
                </div>
                <div className="flex gap-2 w-full md:w-auto">
                  <button
                    onClick={() => setSelectedDossierId(alert.id)}
                    className="flex-1 md:flex-none bg-white/5 hover:bg-white/10 border border-white/10 text-brand-offwhite px-3 py-1.5 rounded text-[10px] font-mono uppercase transition-all cursor-pointer"
                  >
                    Auditar OS
                  </button>
                  <button
                    onClick={() => onAcknowledgeAlert && onAcknowledgeAlert(alert.id)}
                    className="flex-1 md:flex-none bg-brand-orange text-brand-navy hover:bg-brand-orange/85 font-bold px-3 py-1.5 rounded text-[10px] font-mono uppercase transition-all cursor-pointer"
                  >
                    Arquivar Alerta
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Banner */}
      <div className="liquid-glass p-6 rounded-2xl border border-white/10 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <span className="text-[10px] font-mono uppercase text-brand-cyan">CONTROLE DE RETAGUARDA</span>
          <h2 className="text-xl font-display font-bold">Dubes Dashboard de Auditoria Jurídica</h2>
          <p className="text-xs text-brand-muted mt-1">
            Supervisão tática de relatórios com intercepção automatizada contra multas de órgãos de classe (Bloqueio de Engenharia/CREA).
          </p>
        </div>
        <div className="flex gap-2">
          <div className="p-3 bg-white/5 border border-white/10 rounded-xl text-center">
            <p className="text-xs font-mono text-brand-muted">BLOQUEADOS</p>
            <p className="text-md font-display font-bold text-brand-orange mt-0.5">
              {dossiers.filter(d => d.has_forbidden_word).length}
            </p>
          </div>
          <div className="p-3 bg-white/5 border border-white/10 rounded-xl text-center">
            <p className="text-xs font-mono text-brand-muted">PUBLICADOS</p>
            <p className="text-md font-display font-bold text-brand-cyan mt-0.5">
              {dossiers.filter(d => d.status === 'publicado').length}
            </p>
          </div>
        </div>
      </div>

      {/* Operational Donut Chart - Visual overview of statuses */}
      <div className="liquid-glass p-6 rounded-2xl border border-white/10 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        <div className="md:col-span-4 flex justify-center">
          <div className="relative w-32 h-32 flex items-center justify-center">
            {/* SVG Donut Chart with Motion Animations */}
            <svg width="128" height="128" viewBox="0 0 100 100" className="-rotate-90">
              <circle
                cx="50"
                cy="50"
                r="35"
                fill="transparent"
                stroke="rgba(255, 255, 255, 0.05)"
                strokeWidth="10"
              />
              {pctPublicado > 0 && (
                <motion.circle
                  initial={{ strokeDasharray: `0 ${circ}` }}
                  animate={{ strokeDasharray: `${dashPublicado} ${circ}` }}
                  transition={{ duration: 0.8, ease: "easeOut" }}
                  cx="50"
                  cy="50"
                  r="35"
                  fill="transparent"
                  stroke="#38d6c8"
                  strokeWidth="10"
                  strokeDashoffset={offsetPublicado}
                  strokeLinecap="round"
                />
              )}
              {pctPendente > 0 && (
                <motion.circle
                  initial={{ strokeDasharray: `0 ${circ}` }}
                  animate={{ strokeDasharray: `${dashPendente} ${circ}` }}
                  transition={{ duration: 0.8, ease: "easeOut", delay: 0.15 }}
                  cx="50"
                  cy="50"
                  r="35"
                  fill="transparent"
                  stroke="#f47b20"
                  strokeWidth="10"
                  strokeDashoffset={offsetPendente}
                  strokeLinecap="round"
                />
              )}
              {pctRascunho > 0 && (
                <motion.circle
                  initial={{ strokeDasharray: `0 ${circ}` }}
                  animate={{ strokeDasharray: `${dashRascunho} ${circ}` }}
                  transition={{ duration: 0.8, ease: "easeOut", delay: 0.3 }}
                  cx="50"
                  cy="50"
                  r="35"
                  fill="transparent"
                  stroke="#64748b"
                  strokeWidth="10"
                  strokeDashoffset={offsetRascunho}
                  strokeLinecap="round"
                />
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-xl font-display font-bold text-brand-offwhite leading-none">{totalDossiers}</span>
              <span className="text-[8px] font-mono uppercase text-brand-muted mt-1">Dossiês</span>
            </div>
          </div>
        </div>

        <div className="md:col-span-8 flex flex-col gap-3">
          <div>
            <h3 className="text-xs font-mono uppercase text-brand-cyan font-bold tracking-wider">Panorama de Distribuição da Operação</h3>
            <p className="text-[10px] text-brand-muted mt-1 leading-normal">
              Volume total de Ordens de Serviço sob monitoramento e auditoria no Eixo Sul. Dados consolidados em tempo real.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-4 border-t border-white/5 pt-3.5 mt-1">
            <div className="flex items-start gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-brand-cyan mt-1 shrink-0" />
              <div>
                <p className="text-[10px] font-mono text-brand-muted uppercase leading-none">Publicados</p>
                <p className="text-md font-display font-bold text-brand-cyan mt-1 leading-none">{countPublicado}</p>
                <p className="text-[8px] text-brand-muted font-mono mt-0.5 uppercase">({(pctPublicado * 100).toFixed(0)}%)</p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-brand-orange mt-1 shrink-0" />
              <div>
                <p className="text-[10px] font-mono text-brand-muted uppercase leading-none">Pendentes</p>
                <p className="text-md font-display font-bold text-brand-orange mt-1 leading-none">{countPendente}</p>
                <p className="text-[8px] text-brand-muted font-mono mt-0.5 uppercase">({(pctPendente * 100).toFixed(0)}%)</p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <div className="w-2.5 h-2.5 rounded-full bg-slate-500 mt-1 shrink-0" />
              <div>
                <p className="text-[10px] font-mono text-brand-muted uppercase leading-none">Rascunhos</p>
                <p className="text-md font-display font-bold text-slate-400 mt-1 leading-none">{countRascunho}</p>
                <p className="text-[8px] text-brand-muted font-mono mt-0.5 uppercase">({(pctRascunho * 100).toFixed(0)}%)</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        
        {/* Left List */}
        <div className="xl:col-span-1 flex flex-col gap-4">
          <h3 className="text-xs font-mono uppercase text-brand-cyan">Ordens de Serviço sob Monitoramento</h3>
          <div className="flex flex-col gap-3">
            {dossiers.map(d => (
              <div
                key={d.id}
                onClick={() => { if (!editingId) startEditing(d); }}
                className={`liquid-glass p-4 rounded-xl border transition-all cursor-pointer ${
                  editingId === d.id
                    ? 'border-brand-cyan'
                    : d.has_forbidden_word
                    ? 'border-brand-orange/40 bg-brand-orange/5 hover:border-brand-orange'
                    : 'border-white/10 hover:border-white/20'
                }`}
              >
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <h4 className="text-xs font-display font-bold">{d.client_name}</h4>
                    <p className="text-[10px] text-brand-muted flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3 h-3 text-brand-cyan" />
                      {d.location_city} / {d.location_uf}
                    </p>
                  </div>
                  <span className={`px-1.5 py-0.5 rounded font-mono font-bold text-[8px] uppercase ${
                    d.status === 'publicado'
                      ? 'bg-brand-cyan/20 text-brand-cyan border border-brand-cyan/40'
                      : d.status === 'pendente_revisao'
                      ? 'bg-brand-orange/20 text-brand-orange border border-brand-orange/40'
                      : 'bg-white/10 text-brand-offwhite/70 border border-white/20'
                  }`}>
                    {d.status}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5 mt-3 border-t border-white/5 pt-3 text-[9px] font-mono text-brand-muted">
                  <div>
                    <span className="block">CABOS:</span>
                    <span className="font-bold text-brand-offwhite">{d.km_cabeamento} km</span>
                  </div>
                  <div>
                    <span className="block">ANCO.:</span>
                    <span className="font-bold text-brand-offwhite">{d.pontos_ancoragem} un</span>
                  </div>
                  <div>
                    <span className="block">TERRA:</span>
                    <span className="font-bold text-brand-offwhite">{d.resistencia_ohm} Ω</span>
                  </div>
                </div>

                {/* Warning icon for forbidden words */}
                {d.has_forbidden_word && (
                  <div className="mt-3 bg-brand-orange/10 border border-brand-orange/30 p-2 rounded text-[9px] text-brand-orange flex items-center gap-1.5 font-mono uppercase">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                    <span>Termo Banido Detectado pela IA!</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Right Editor Panel */}
        <div className="xl:col-span-2">
          {editingId ? (
            <div className="liquid-glass p-6 rounded-xl border border-brand-cyan/30 flex flex-col gap-5 relative">
              <div className="flex justify-between items-start pb-4 border-b border-white/10">
                <div>
                  <span className="text-[10px] font-mono uppercase text-brand-cyan">MODO DE AUDITORIA EDITORIAL</span>
                  <h3 className="text-md font-display font-bold">Ajustes Inline e Redação Técnica</h3>
                </div>
                <button
                  onClick={() => setEditingId(null)}
                  className="text-xs font-mono uppercase text-brand-muted hover:text-brand-offwhite bg-white/5 px-2.5 py-1 rounded"
                >
                  Cancelar
                </button>
              </div>

              {/* Form fields */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-mono uppercase text-brand-muted">Nome do Cliente</label>
                  <input
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="bg-brand-navy border border-white/10 rounded-lg p-2.5 text-xs text-brand-offwhite focus:outline-none focus:border-brand-cyan"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-mono uppercase text-brand-muted">Cidade</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="bg-brand-navy border border-white/10 rounded-lg p-2.5 text-xs text-brand-offwhite focus:outline-none focus:border-brand-cyan"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-mono uppercase text-brand-muted">Estado (UF)</label>
                  <select
                    value={uf}
                    onChange={(e) => setUf(e.target.value)}
                    className="bg-brand-navy border border-white/10 rounded-lg p-2.5 text-xs text-brand-offwhite focus:outline-none focus:border-brand-cyan"
                  >
                    <option value="RS">RS - Rio Grande do Sul</option>
                    <option value="SC">SC - Santa Catarina</option>
                    <option value="PR">PR - Paraná</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-mono uppercase text-brand-muted">Data Início</label>
                  <input
                    type="text"
                    value={dataInicioAdmin}
                    onChange={(e) => setDataInicioAdmin(e.target.value)}
                    placeholder="DD/MM/AAAA"
                    className="bg-brand-navy border border-white/10 rounded-lg p-2.5 text-xs text-brand-offwhite focus:outline-none focus:border-brand-cyan font-mono"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-mono uppercase text-brand-muted">Data Fim</label>
                  <input
                    type="text"
                    value={dataFimAdmin}
                    onChange={(e) => setDataFimAdmin(e.target.value)}
                    placeholder="DD/MM/AAAA"
                    className="bg-brand-navy border border-white/10 rounded-lg p-2.5 text-xs text-brand-offwhite focus:outline-none focus:border-brand-cyan font-mono"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-mono uppercase text-brand-muted">Dias Execução</label>
                  <input
                    type="number"
                    min="1"
                    value={diasExecAdmin || ''}
                    onChange={(e) => setDiasExecAdmin(Number(e.target.value))}
                    className="bg-brand-navy border border-white/10 rounded-lg p-2.5 text-xs text-brand-offwhite focus:outline-none focus:border-brand-cyan"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-4">
                
                {/* Narrativa Contexto */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex justify-between items-center text-[10px] font-mono">
                    <span className="text-brand-muted uppercase">1. CONTEXTO DO SERVIÇO</span>
                    <span className="text-brand-cyan uppercase">SUGESTÃO DA IA</span>
                  </div>
                  <textarea
                    value={narrativeContext}
                    onChange={(e) => setNarrativeContext(e.target.value)}
                    className="bg-brand-navy border border-white/10 rounded-lg p-3 text-xs text-brand-offwhite h-24 focus:outline-none focus:border-brand-cyan font-sans"
                  />
                </div>

                {/* Narrativa Desafio */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex justify-between items-center text-[10px] font-mono">
                    <span className="text-brand-muted uppercase">2. DESAFIOS MITIGADOS</span>
                    <span className="text-brand-cyan uppercase">SUGESTÃO DA IA</span>
                  </div>
                  <textarea
                    value={narrativeChallenge}
                    onChange={(e) => setNarrativeChallenge(e.target.value)}
                    className="bg-brand-navy border border-white/10 rounded-lg p-3 text-xs text-brand-offwhite h-24 focus:outline-none focus:border-brand-cyan font-sans"
                  />
                </div>

                {/* Fechamento Tecnico / Compliance statement */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex justify-between items-center text-[10px] font-mono">
                    <span className="text-brand-muted uppercase">3. FECHAMENTO TÉCNICO REGULATÓRIO</span>
                    <span className="text-brand-cyan uppercase">SUGESTÃO DA IA</span>
                  </div>
                  <textarea
                    value={narrativeClosure}
                    onChange={(e) => setNarrativeClosure(e.target.value)}
                    className="bg-brand-navy border border-white/10 rounded-lg p-3 text-xs text-brand-offwhite h-24 focus:outline-none focus:border-brand-cyan font-sans"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-white/10 flex justify-between items-center gap-4">
                <div className="flex gap-2">
                  {onDownloadPDF && (
                    <button
                      onClick={() => onDownloadPDF(dossiers.find(d => d.id === editingId)!)}
                      className="bg-brand-cyan/15 hover:bg-brand-cyan/25 text-brand-cyan border border-brand-cyan/30 hover:border-brand-cyan/50 px-4 py-2 rounded-lg text-xs font-display font-medium transition-all inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Visualizar PDF
                    </button>
                  )}

                  <button
                    onClick={handleSaveEdit}
                    className="bg-white/5 hover:bg-white/10 text-brand-offwhite border border-white/10 hover:border-white/20 px-4 py-2 rounded-lg text-xs font-display font-medium transition-all cursor-pointer"
                  >
                    Salvar Edição Rápida
                  </button>
                </div>

                <button
                  onClick={() => handlePublish(dossiers.find(d => d.id === editingId)!)}
                  disabled={publishing}
                  className="bg-brand-cyan text-brand-navy hover:bg-brand-cyan/85 px-6 py-2.5 rounded-lg text-xs font-display font-bold transition-all inline-flex items-center gap-1.5 shadow"
                >
                  {publishing ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Publicando...
                    </>
                  ) : (
                    <>
                      <FileCheck className="w-4 h-4" />
                      Aprovar e Publicar
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="border-2 border-dashed border-white/10 rounded-xl p-12 text-center bg-white/5 flex flex-col items-center justify-center gap-2 h-full min-h-[400px]">
              <Workflow className="w-10 h-10 text-brand-cyan/40" />
              <h3 className="text-sm font-display font-bold mt-2">Nenhum Dossiê em Edição</h3>
              <p className="text-xs text-brand-muted max-w-sm mt-1">
                Selecione um relatório na coluna à esquerda para iniciar a revisão de conformidade jurídica, editar as seções geradas por IA e liberar a página do cliente.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ==========================================
// PERSONA 3: PUBLIC CLIENT DOSSIER VIEW
// ==========================================
function PublicDossierView({
  dossiers,
  activeDossier,
  setSelectedDossierId,
  onDownloadPDF
}: {
  dossiers: Dossier[];
  activeDossier: Dossier;
  setSelectedDossierId: (id: string) => void;
  onDownloadPDF?: (d: Dossier) => void;
}) {
  const [sliderPositions, setSliderPositions] = useState<{ [key: string]: number }>({});

  const handleSliderChange = (stepId: string, val: number) => {
    setSliderPositions(prev => ({
      ...prev,
      [stepId]: val
    }));
  };

  // Check if active OS is published
  const isPublished = activeDossier?.status === 'publicado';

  return (
    <div className="flex flex-col gap-6 flex-1">
      
      {/* Selector of OS for showcase */}
      <div className="bg-white/5 border border-white/10 p-4 rounded-xl flex flex-col md:flex-row justify-between items-center gap-4">
        <div>
          <h3 className="text-xs font-mono uppercase text-brand-cyan">Simulação de Página Exclusiva do Cliente</h3>
          <p className="text-[10px] text-brand-muted mt-0.5">
            Visualize o dossiê final exatamente como o provedor de internet (ISP) o acessará pelo link comercial enviado.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="text-xs font-mono text-brand-muted uppercase">EXIBIR DOSSIÊ DA OS:</label>
          <select
            value={activeDossier?.id || ''}
            onChange={(e) => setSelectedDossierId(e.target.value)}
            className="bg-brand-navy border border-white/20 rounded-lg py-1.5 px-3 text-xs text-brand-offwhite focus:outline-none focus:border-brand-cyan"
          >
            {dossiers.map(d => (
              <option key={d.id} value={d.id}>
                {d.client_name} - {d.location_city}
              </option>
            ))}
          </select>
        </div>
      </div>

      {!isPublished ? (
        <div className="border-2 border-dashed border-brand-orange/20 rounded-2xl p-12 text-center bg-brand-orange/5 flex flex-col items-center justify-center gap-3 min-h-[400px]">
          <Lock className="w-12 h-12 text-brand-orange animate-bounce" />
          <h3 className="text-lg font-display font-bold text-brand-orange">Dossiê Não Publicado Ainda</h3>
          <p className="text-xs text-brand-muted max-w-md mt-1">
            Esta ordem de serviço da <strong>{activeDossier?.client_name}</strong> está em status de <strong>{activeDossier?.status}</strong>. 
            Vá até a aba de **Dashboard (Revisão)** ou salve o checklist de campo e envie para processamento por IA para publicá-lo.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-8">
          
          {/* CLIENT PAGE BRAND HEADER (Highly structured in Liquid Signal theme) */}
          <div className="liquid-glass p-8 rounded-2xl border border-white/10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6 relative overflow-hidden">
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono uppercase tracking-widest text-brand-cyan px-2.5 py-1 bg-brand-cyan/10 border border-brand-cyan/20 rounded">
                  DOCUMENTAÇÃO TÉCNICA OFICIAL
                </span>
                <span className="text-[10px] font-mono uppercase text-brand-muted">
                  ID: {activeDossier.id.substring(0, 8)}
                </span>
              </div>
              <h2 className="text-3xl font-display font-bold tracking-tight text-brand-offwhite md:max-w-xl">
                Dossiê de Serviço Técnico
              </h2>
              <div className="flex flex-wrap items-center gap-y-2 gap-x-4 text-xs text-brand-muted mt-1 font-sans">
                <span className="flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-brand-cyan" />
                  {activeDossier.location_city} / {activeDossier.location_uf}
                </span>
                <span className="flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-brand-cyan" />
                  Concluído em: {new Date(activeDossier.created_at).toLocaleDateString('pt-BR')}
                </span>
              </div>

              {onDownloadPDF && (
                <div className="mt-4">
                  <button
                    onClick={() => onDownloadPDF(activeDossier)}
                    className="bg-brand-cyan text-brand-navy hover:bg-brand-cyan/85 px-5 py-2 rounded-lg text-xs font-display font-bold shadow-lg shadow-brand-cyan/10 transition-all inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Baixar Dossiê Técnico PDF (Oficial)
                  </button>
                </div>
              )}
            </div>

            {/* Compliance Badges strictly governed by checkboxes (Decision 3-B) */}
            <div className="flex flex-row md:flex-col lg:flex-row gap-3">
              <div className={`p-4 rounded-xl border flex items-center gap-3 text-left transition-all ${
                activeDossier.nr35_atestada
                  ? 'bg-brand-cyan/10 border-brand-cyan/40 text-brand-cyan'
                  : 'bg-white/5 border-white/10 text-brand-muted'
              }`}>
                <FileText className={`w-8 h-8 ${activeDossier.nr35_atestada ? 'text-brand-cyan' : 'text-brand-muted'}`} />
                <div>
                  <h4 className="text-xs font-mono uppercase tracking-wider font-bold">CONFORME NR-35</h4>
                  <p className="text-[9px] font-sans">Trabalho em Altura Atestado</p>
                </div>
              </div>

              <div className={`p-4 rounded-xl border flex items-center gap-3 text-left transition-all ${
                activeDossier.nr10_atestada
                  ? 'bg-brand-cyan/10 border-brand-cyan/40 text-brand-cyan'
                  : 'bg-white/5 border-white/10 text-brand-muted'
              }`}>
                <Activity className={`w-8 h-8 ${activeDossier.nr10_atestada ? 'text-brand-cyan' : 'text-brand-muted'}`} />
                <div>
                  <h4 className="text-xs font-mono uppercase tracking-wider font-bold">CONFORME NR-10</h4>
                  <p className="text-[9px] font-sans">Segurança Elétrica Atestada</p>
                </div>
              </div>
            </div>
          </div>

          {/* Section: Context & Desafio */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            
            {/* Context Narrative */}
            <div className="lg:col-span-8 liquid-glass p-6 rounded-2xl border border-white/10 flex flex-col gap-4">
              <div className="flex items-center gap-2 pb-2 border-b border-white/10">
                <FileText className="w-4 h-4 text-brand-cyan" />
                <h3 className="text-xs font-mono uppercase text-brand-cyan font-bold tracking-wider">Metadados de Obra & Contextualização</h3>
              </div>
              <div className="text-xs text-brand-offwhite/90 leading-relaxed font-sans flex flex-col gap-3">
                <p>{activeDossier.contexto_narrativa}</p>
                <p className="border-l-2 border-brand-cyan/40 pl-3 bg-white/5 py-3 rounded-r text-brand-cyan font-mono italic">
                  {activeDossier.fechamento_tecnico}
                </p>
              </div>
            </div>

            {/* Quick telemetry metrics */}
            <div className="lg:col-span-4 flex flex-col gap-6">
              
              <div className="liquid-glass p-6 rounded-2xl border border-white/10 flex flex-col gap-4">
                <div className="flex items-center gap-2 pb-2 border-b border-white/10">
                  <Activity className="w-4 h-4 text-brand-cyan" />
                  <h3 className="text-xs font-mono uppercase text-brand-cyan font-bold tracking-wider">Telemetria de Campo</h3>
                </div>
                <div className="flex flex-col gap-3 font-mono">
                  <div className="flex justify-between items-center py-2 border-b border-white/5">
                    <span className="text-[9px] text-brand-muted uppercase">Rota de Fiação</span>
                    <span className="text-sm font-bold text-brand-cyan">{activeDossier.km_cabeamento} KM</span>
                  </div>
                  <div className="flex justify-between items-center py-2 border-b border-white/5">
                    <span className="text-[9px] text-brand-muted uppercase">Pontos Vistoriados</span>
                    <span className="text-sm font-bold text-brand-cyan">{activeDossier.pontos_ancoragem} UNIDADES</span>
                  </div>
                  <div className="flex justify-between items-center py-2 border-b border-white/5">
                    <span className="text-[9px] text-brand-muted uppercase">Medição de Terra</span>
                    <span className="text-sm font-bold text-brand-cyan">{activeDossier.resistencia_ohm} OHMS</span>
                  </div>
                </div>
              </div>

              {/* Legal liability sign */}
              <div className="bg-brand-orange/5 border border-brand-orange/30 p-4 rounded-2xl flex flex-col gap-2 text-xs text-brand-orange">
                <div className="flex items-center gap-1.5 font-mono uppercase font-bold text-[10px]">
                  <ShieldAlert className="w-4 h-4" />
                  <span>Governança Jurídica</span>
                </div>
                <p className="text-[10px] text-brand-offwhite/80 font-sans leading-relaxed">
                  Os relatórios e fotografias deste dossiê estão protegidos sob responsabilidade civil e técnica de <strong>Rafael (Diretor de Operações)</strong>, com rastreabilidade criptografada.
                </p>
              </div>
            </div>
          </div>

          {/* Section: Before/After Sliders for the 6 steps (Decision 2-A) */}
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-2 pb-2 border-b border-white/10">
              <Eye className="w-4 h-4 text-brand-cyan" />
              <h3 className="text-xs font-mono uppercase text-brand-cyan font-bold tracking-wider">Registro Fotográfico Interativo (Antes e Depois)</h3>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {activeDossier.dossier_steps?.map(step => {
                // Seed pictures if none present
                const beforeImg = `https://picsum.photos/seed/before${step.step_index}/800/600`;
                const afterImg = step.image_url || `https://picsum.photos/seed/after${step.step_index}/800/600`;

                return (
                  <div key={step.id} className="liquid-glass rounded-2xl border border-white/10 overflow-hidden flex flex-col">
                    
                    {/* High-Performance Pointer-based Slider */}
                    <BeforeAfterSlider
                      stepId={step.id}
                      stepIdx={step.step_index}
                      stepTitle={step.step_title}
                      beforeImg={beforeImg}
                      afterImg={afterImg}
                    />

                    {/* Step descriptions */}
                    <div className="p-4 flex flex-col gap-1.5 flex-1 justify-between">
                      <div>
                        <span className="text-[8px] font-mono uppercase text-brand-cyan font-bold">ETAPA {step.step_index}</span>
                        <h4 className="text-xs font-display font-bold leading-tight line-clamp-1 text-brand-offwhite">{step.step_title}</h4>
                        <p className="text-[10px] text-brand-muted mt-1 leading-relaxed font-sans line-clamp-2">
                          {step.refined_text || step.transcribed_text}
                        </p>
                      </div>
                      <div className="pt-2 border-t border-white/5 flex justify-between items-center text-[8px] text-brand-muted font-mono uppercase">
                        <span>CONFORME NR DE SEGURANÇA</span>
                        <span>EM TEMPO REAL</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ==========================================
// COMPONENTE: SLIDER ANTES E DEPOIS PREMIUM (POINTER EVENTS & HAPTIC)
// ==========================================
interface BeforeAfterSliderProps {
  stepId: string;
  stepIdx: number;
  stepTitle: string;
  beforeImg: string;
  afterImg: string;
}

function BeforeAfterSlider({
  stepId,
  stepIdx,
  stepTitle,
  beforeImg,
  afterImg
}: BeforeAfterSliderProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [sliderPos, setSliderPos] = useState<number>(50);
  const [isSliding, setIsSliding] = useState<boolean>(false);
  const [containerWidth, setContainerWidth] = useState<number>(400);

  // Safely observe container size using ResizeObserver (Decision 4-B / Responsive Guidelines)
  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerWidth(entry.contentRect.width);
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  // Smooth slide update handler
  const handleMove = (clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    const percentage = Math.max(0, Math.min(100, (x / rect.width) * 100));
    setSliderPos(percentage);
    
    // Haptic feedback trigger for mobile touch interactions
    if (typeof window !== 'undefined' && window.navigator && window.navigator.vibrate) {
      window.navigator.vibrate(5);
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    setIsSliding(true);
    handleMove(e.clientX);
    if (containerRef.current) {
      containerRef.current.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isSliding) return;
    handleMove(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    setIsSliding(false);
    if (containerRef.current) {
      containerRef.current.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative aspect-[4/3] w-full overflow-hidden select-none bg-brand-navy cursor-ew-resize rounded-t-2xl touch-none group"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {/* BEFORE IMAGE (Always back) */}
      <img
        src={beforeImg}
        alt="Situação de Não Conformidade"
        className="absolute inset-0 w-full h-full object-cover filter grayscale brightness-75 transition-all duration-200"
        referrerPolicy="no-referrer"
      />

      {/* AFTER IMAGE (Absolutely overlayed, width clipped by slider position) */}
      <div
        className="absolute inset-0 overflow-hidden pointer-events-none"
        style={{ width: `${sliderPos}%` }}
      >
        <img
          src={afterImg}
          alt="Intervenção Técnica Executada"
          className="absolute inset-0 w-full h-full object-cover max-w-none"
          style={{ width: containerWidth, height: '100%' }}
          referrerPolicy="no-referrer"
        />
      </div>

      {/* Design Labels at root of slider container to prevent clipping during slide */}
      <div className="absolute top-4 left-4 z-20 px-2.5 py-1 bg-black/60 backdrop-blur-md rounded text-[9px] font-mono tracking-wider text-brand-offwhite pointer-events-none">
        ANTES (NÃO-CONFORMIDADE)
      </div>
      <div className="absolute top-4 right-4 z-20 px-2.5 py-1 bg-brand-cyan/20 backdrop-blur-md rounded text-[9px] font-mono tracking-wider text-brand-cyan border border-brand-cyan/30 pointer-events-none">
        DEPOIS (INSTALAÇÃO)
      </div>

      {/* SLIDER CONTROLLER HANDLE BAR */}
      <div
        className="absolute top-0 bottom-0 w-0.5 bg-brand-cyan z-20 pointer-events-none"
        style={{ left: `${sliderPos}%` }}
      >
        <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-brand-navy border-2 border-brand-cyan flex items-center justify-center shadow-lg shadow-brand-cyan/40 scale-100 hover:scale-110 transition-transform duration-150">
          <SlidersHorizontal className="w-3.5 h-3.5 text-brand-cyan animate-pulse" />
        </div>
      </div>
    </div>
  );
}

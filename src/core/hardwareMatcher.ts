import type { PcSpecs, SystemRequirements } from './types.ts';

export interface HardwareMatchResult {
  compatible: boolean | null; // null = insufficient data
  mismatch: number | null; // 0 = ok, 0.5 = borderline/recommended unmet, 1 = below minimum
  reason: string;
}

function estimateGpuTierFromName(gpuName?: string | null): number | null {
  if (!gpuName) return null;
  const g = gpuName.toLowerCase();
  if (/intel\s*(hd|uhd|iris)|integrated|vega\s*[368]|gt\s*(6|7|10)\d0/.test(g)) return 1;
  if (/gtx\s*(750|950|960|1050|1650)|rx\s*(460|550|560|570|6400)/.test(g)) return 2;
  if (/gtx\s*(970|980|1060|1070|1660)|rtx\s*(2060|3050)|rx\s*(580|590|5500|5600|6500|6600)/.test(g)) return 3;
  if (/gtx\s*1080|rtx\s*(2070|2080|3060|3070|4060|4070)|rx\s*(5700|6700|6800|7700|7800)/.test(g)) return 4;
  if (/rtx\s*(3080|3090|4080|4090|5080|5090)|rx\s*(6900|6950|7900)/.test(g)) return 5;
  return null;
}

/**
 * Evaluates PC hardware specs against a game's minimum & recommended requirements.
 * Never fabricates missing requirements — returns `compatible: null` when unknown.
 */
export function evaluateHardwareCompatibility(
  pcSpecs: PcSpecs | null | undefined,
  requirements: SystemRequirements[]
): HardwareMatchResult {
  if (!pcSpecs) {
    return { compatible: null, mismatch: null, reason: 'Характеристики ПК не указаны.' };
  }

  const pcReqs = requirements.filter(r => r.platform === 'pc');
  const minReq = pcReqs.find(r => r.tier === 'minimum');
  const recReq = pcReqs.find(r => r.tier === 'recommended');

  if (!minReq && !recReq) {
    return { compatible: null, mismatch: null, reason: 'Системные требования для этой игры пока отсутствуют.' };
  }

  const userGpuTier = pcSpecs.gpuTier ?? estimateGpuTierFromName(pcSpecs.gpuName);
  const issuesMin: string[] = [];
  const issuesRec: string[] = [];
  let checkedAny = false;

  if (minReq) {
    if (typeof pcSpecs.ramGb === 'number' && typeof minReq.ramGb === 'number') {
      checkedAny = true;
      if (pcSpecs.ramGb < minReq.ramGb) {
        issuesMin.push(`ОЗУ ${pcSpecs.ramGb} ГБ < мин. ${minReq.ramGb} ГБ`);
      }
    }
    if (typeof pcSpecs.storageGb === 'number' && typeof minReq.storageGb === 'number') {
      checkedAny = true;
      if (pcSpecs.storageGb < minReq.storageGb) {
        issuesMin.push(`Место ${pcSpecs.storageGb} ГБ < мин. ${minReq.storageGb} ГБ`);
      }
    }
    const minGpuTier = estimateGpuTierFromName(minReq.gpu);
    if (userGpuTier !== null && minGpuTier !== null) {
      checkedAny = true;
      if (userGpuTier < minGpuTier) {
        issuesMin.push(`GPU ниже минимального уровня (${minReq.gpu})`);
      }
    }
  }

  if (issuesMin.length > 0) {
    return { compatible: false, mismatch: 1, reason: issuesMin.join('; ') };
  }

  if (recReq) {
    if (typeof pcSpecs.ramGb === 'number' && typeof recReq.ramGb === 'number') {
      checkedAny = true;
      if (pcSpecs.ramGb < recReq.ramGb) {
        issuesRec.push(`ОЗУ ${pcSpecs.ramGb} ГБ < рек. ${recReq.ramGb} ГБ`);
      }
    }
    const recGpuTier = estimateGpuTierFromName(recReq.gpu);
    if (userGpuTier !== null && recGpuTier !== null) {
      checkedAny = true;
      if (userGpuTier < recGpuTier) {
        issuesRec.push(`GPU ниже рекомендуемого уровня (${recReq.gpu})`);
      }
    }
  }

  if (!checkedAny) {
    return { compatible: null, mismatch: null, reason: 'Недостаточно сопоставимых параметров ПК и игры.' };
  }

  if (issuesRec.length > 0) {
    return { compatible: true, mismatch: 0.35, reason: `Проходит минимум, но: ${issuesRec.join('; ')}` };
  }

  return { compatible: true, mismatch: 0, reason: 'Соответствует системным требованиям.' };
}

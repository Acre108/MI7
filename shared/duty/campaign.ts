import { flats, residentTile, safeTile } from './site';
import { newShift, startCase, startingPlayer, type CaseRecord, type Observation, type Shift } from './shift';

export const findings = ['Water levels recorded; source undetermined', 'Resident welfare took priority', 'Conditions stabilised; handed over to Housing'] as const;
type Finding = typeof findings[number];
export type Report = {
  finding: Finding;
  safe: number;
  transported: number;
  peak: number;
  open: boolean;
  observations: Observation[];
  statements?: CaseRecord['statements'];
  radio: string[];
};
export type Campaign = {
  version: 1;
  shift: Shift;
  watch: number;
  leave?: number;
  requestedLeave?: number;
  reports: Report[];
  pending?: Shift;
  office: boolean;
};
export function newCampaign(shift = newShift()): Campaign {
  return { version: 1, shift, watch: 1, reports: [], office: false };
}
export function fileReport(campaign: Campaign, finding: Finding) {
  const { shift } = campaign;
  if (campaign.office || (shift.phase !== 'contained' && shift.phase !== 'relief')) return;
  const open = shift.phase === 'relief';
  campaign.reports.push({
    finding, open, safe: shift.residents.filter(resident => resident.safe).length,
    transported: Number(shift.caseRecord?.ambulance?.departed ?? false),
    peak: Math.round(shift.peak * 1000), observations: [...(shift.caseRecord?.observations ?? [])],
    statements: [...(shift.caseRecord?.statements ?? [])], radio: [...shift.log],
  });
  if (open) campaign.pending = structuredClone(shift);
  else delete campaign.pending;
  campaign.office = true;
}
export function agreeLeave(campaign: Campaign, id: number) {
  if (campaign.office) campaign.requestedLeave = campaign.requestedLeave === id ? undefined : id;
}
export function nextWatch(campaign: Campaign, followUp: boolean) {
  if (!campaign.office) return;
  const pending = campaign.pending;
  if (followUp !== Boolean(pending)) return;
  const shift = newShift();
  startCase(shift);
  if (followUp && pending) {
    shift.residents.forEach((resident, id) => {
      resident.safe = pending.residents[id].safe;
      if (resident.safe) [resident.x, resident.z] = safeTile(id);
      else [resident.x, resident.z] = residentTile(id);
    });
    // Housing holds the flats between watches while emergency crews pump out standing water.
    shift.water = pending.water.map(water => Math.max(0, water - .3));
    shift.peak = pending.peak;
    if (pending.caseRecord) {
      const { probe, observations, highWater, statements, ambulance } = pending.caseRecord;
      shift.caseRecord = { ...shift.caseRecord!, observations: [...observations], highWater: [...highWater],
        statements: [...(statements ?? [])],
        ambulance: ambulance && !ambulance.departed ? { ...ambulance, arrives: 6 } : null,
        probe: probe ? { flat: probe.flat, next: 4 } : null };
    }
    shift.log = ['18:12  Housing overnight update · ' + flats.map((name, i) => name + ' ' + Math.round(shift.water[i] * 1000) + ' mm').join(' · ')];
    delete campaign.pending;
  }
  shift.player = startingPlayer();
  campaign.watch++;
  campaign.leave = campaign.requestedLeave;
  shift.unavailable = campaign.leave;
  delete campaign.requestedLeave;
  campaign.office = false;
  campaign.shift = shift;
}

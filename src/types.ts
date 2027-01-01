export interface NextStep {
  h: string;
  p: string;
  cur: number;
  goal: number;
  unit: string;
}

export interface AlertItem {
  id: string;
  kind: 'good' | 'bad';
  name: string;
  rule: string;
  on: boolean;
  now: string;
}

export interface IndicatorItem {
  id: string;
  group: string;
  name: string;
  unit: string;
  date: string;
  value: number;
  level: 'green' | 'yellow' | 'red';
  why: string;
  extra?: string;
  rule: string;
  src: string;
  series: [string, number][];
}

export interface DashboardData {
  updated: string;
  regime: string;
  phase: number;
  live: {
    phase: string;
    no: number;
    since: string;
    day: number;
    asof: string;
    season: string;
  };
  next: NextStep[];
  stress: number;
  alerts: AlertItem[];
  indicators: IndicatorItem[];
}

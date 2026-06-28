export type BaseChartConfig = {
  id?: string;
  type: string;
  title?: string;

  score?: number;
  reasoning?: string[];
  warnings?: string[];

  rendererCompatible?: boolean;
};

/* --------------------------------------------------
   Standard XY Charts
-------------------------------------------------- */

export type XYChartConfig = BaseChartConfig & {
  x: string;
  y: string;
};

/* --------------------------------------------------
   Multi-Series Charts
-------------------------------------------------- */

export type MultiSeriesChartConfig = XYChartConfig & {
  y2?: string;
  z?: string;
};

/* --------------------------------------------------
   Pie / Treemap
-------------------------------------------------- */

export type CategoryValueChartConfig = BaseChartConfig & {
  category: string;
  value: string;
};

/* --------------------------------------------------
   Union Type
-------------------------------------------------- */

export type ChartConfig =
  | XYChartConfig
  | MultiSeriesChartConfig
  | CategoryValueChartConfig;

/* --------------------------------------------------
   Dashboard Models
-------------------------------------------------- */

export type DashboardDataRow = Record<string, any>;

export type DashboardState = {
  id?: string;
  title: string;
  charts: ChartConfig[];
  data: DashboardDataRow[];
};

/* --------------------------------------------------
   Dashboard Actions
-------------------------------------------------- */

export type DashboardAction =
  | {
      action: "add_chart";
      chart: ChartConfig;
    }
  | {
      action: "remove_chart";
      index: number;
    }
  | {
      action: "add_kpi";
      metric: string;
    }
  | {
      action: "update_title";
      title: string;
    };
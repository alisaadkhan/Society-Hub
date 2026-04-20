import { useEffect, useMemo, useState } from "react";
import { ComposableMap, Geographies, Geography, ZoomableGroup } from "react-simple-maps";
import { scaleSequential } from "d3-scale";
import { interpolateBlues } from "d3-scale-chromatic";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Globe2, Loader2 } from "lucide-react";

// World atlas — small, public-domain TopoJSON
const GEO_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json";

// Match audit_logs.location_country values to TopoJSON country names.
// Keep this minimal; unknowns fall through.
const COUNTRY_ALIASES: Record<string, string> = {
  "USA": "United States of America",
  "United States": "United States of America",
  "UK": "United Kingdom",
  "UAE": "United Arab Emirates",
  "South Korea": "Korea, Republic of",
  "Russia": "Russian Federation",
  "Vietnam": "Viet Nam",
};

type Row = { country: string; hits: number };

export default function AttendanceHeatmap() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [hover, setHover] = useState<{ name: string; hits: number } | null>(null);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.from("attendance_geo").select("country, hits").order("hits", { ascending: false });
      if (!error) setRows((data ?? []) as Row[]);
      setLoading(false);
    })();
  }, []);

  const lookup = useMemo(() => {
    const m = new Map<string, number>();
    rows.forEach((r) => {
      const key = (COUNTRY_ALIASES[r.country] ?? r.country).toLowerCase();
      m.set(key, (m.get(key) ?? 0) + r.hits);
    });
    return m;
  }, [rows]);

  const max = Math.max(1, ...rows.map((r) => r.hits));
  const color = scaleSequential(interpolateBlues).domain([0, max]);

  return (
    <Card className="surface-card p-5">
      <div className="flex items-center justify-between mb-4">
        <div>
          <div className="font-semibold flex items-center gap-2">
            <Globe2 className="h-4 w-4 text-primary" />
            Attendance Heatmap
          </div>
          <div className="text-xs text-muted-foreground">Geo-IP signals from logins and event check-ins.</div>
        </div>
        {hover && (
          <div className="text-sm">
            <span className="font-medium">{hover.name}</span>
            <span className="text-muted-foreground"> · {hover.hits} hits</span>
          </div>
        )}
      </div>

      <div className="relative rounded-lg border border-border bg-muted/20 overflow-hidden" style={{ height: 360 }}>
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        )}
        <ComposableMap projectionConfig={{ scale: 140 }} width={800} height={360} style={{ width: "100%", height: "100%" }}>
          <ZoomableGroup zoom={1} center={[10, 20]}>
            <Geographies geography={GEO_URL}>
              {({ geographies }) =>
                geographies.map((geo) => {
                  const name = geo.properties.name as string;
                  const hits = lookup.get(name.toLowerCase()) ?? 0;
                  return (
                    <Geography
                      key={geo.rsmKey}
                      geography={geo}
                      onMouseEnter={() => setHover({ name, hits })}
                      onMouseLeave={() => setHover(null)}
                      style={{
                        default: {
                          fill: hits > 0 ? String(color(hits)) : "hsl(var(--muted))",
                          stroke: "hsl(var(--border))",
                          strokeWidth: 0.4,
                          outline: "none",
                        },
                        hover: { fill: "hsl(var(--primary))", outline: "none", cursor: "pointer" },
                        pressed: { fill: "hsl(var(--primary))", outline: "none" },
                      }}
                    />
                  );
                })
              }
            </Geographies>
          </ZoomableGroup>
        </ComposableMap>
      </div>

      {/* Top countries list */}
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {rows.slice(0, 6).map((r) => (
          <div key={r.country} className="flex items-center justify-between text-sm rounded-md px-3 py-2 bg-muted/30">
            <span className="truncate">{r.country}</span>
            <span className="font-mono text-xs text-muted-foreground">{r.hits}</span>
          </div>
        ))}
        {rows.length === 0 && !loading && (
          <div className="text-sm text-muted-foreground col-span-2 text-center py-4">
            No geo-IP data yet — sign in or scan attendance to populate.
          </div>
        )}
      </div>
    </Card>
  );
}

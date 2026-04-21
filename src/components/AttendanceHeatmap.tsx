import { useEffect, useMemo, useState } from "react";
import { ComposableMap, Geographies, Geography, Marker, ZoomableGroup } from "react-simple-maps";
import { scaleSequential } from "d3-scale";
import { interpolateBlues } from "d3-scale-chromatic";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Globe2, Loader2, MapPin } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

const GEO_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json";

const COUNTRY_ALIASES: Record<string, string> = {
  USA: "United States of America",
  "United States": "United States of America",
  UK: "United Kingdom",
  UAE: "United Arab Emirates",
  "South Korea": "Korea, Republic of",
  Russia: "Russian Federation",
  Vietnam: "Viet Nam",
};

type CountryRow = { country: string; hits: number };
type CityRow = { city: string; country: string; lat: number; lng: number; hits: number; last_seen: string };
type Range = "7d" | "30d" | "all";

export default function AttendanceHeatmap() {
  const [countries, setCountries] = useState<CountryRow[]>([]);
  const [cities, setCities] = useState<CityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<Range>("all");
  const [hover, setHover] = useState<{ name: string; hits: number } | null>(null);
  const [selected, setSelected] = useState<CityRow | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const since =
        range === "7d"
          ? new Date(Date.now() - 7 * 864e5).toISOString()
          : range === "30d"
          ? new Date(Date.now() - 30 * 864e5).toISOString()
          : null;

      // Country aggregation: pull from audit_logs to honor time window
      const ql = supabase
        .from("audit_logs")
        .select("location_country, location_city, latitude, longitude, created_at")
        .not("location_country", "is", null);
      if (since) ql.gte("created_at", since);
      const { data: rows } = await ql.limit(5000);

      const cMap = new Map<string, number>();
      const cityMap = new Map<string, CityRow>();
      (rows ?? []).forEach((r: any) => {
        if (r.location_country) cMap.set(r.location_country, (cMap.get(r.location_country) ?? 0) + 1);
        if (r.latitude != null && r.longitude != null) {
          const key = `${r.location_city ?? "Unknown"}|${r.location_country ?? "Unknown"}`;
          const cur = cityMap.get(key);
          if (cur) {
            cur.hits += 1;
            if (r.created_at > cur.last_seen) cur.last_seen = r.created_at;
          } else {
            cityMap.set(key, {
              city: r.location_city ?? "Unknown",
              country: r.location_country ?? "Unknown",
              lat: Number(r.latitude),
              lng: Number(r.longitude),
              hits: 1,
              last_seen: r.created_at,
            });
          }
        }
      });

      setCountries(
        [...cMap.entries()].map(([country, hits]) => ({ country, hits })).sort((a, b) => b.hits - a.hits),
      );
      setCities([...cityMap.values()].sort((a, b) => b.hits - a.hits));
      setLoading(false);
    })();
  }, [range]);

  const lookup = useMemo(() => {
    const m = new Map<string, number>();
    countries.forEach((r) => {
      const key = (COUNTRY_ALIASES[r.country] ?? r.country).toLowerCase();
      m.set(key, (m.get(key) ?? 0) + r.hits);
    });
    return m;
  }, [countries]);

  const max = Math.max(1, ...countries.map((r) => r.hits));
  const cityMax = Math.max(1, ...cities.map((r) => r.hits));
  const color = scaleSequential(interpolateBlues).domain([0, max]);

  const RANGE_LABEL: Record<Range, string> = { "7d": "Last 7 days", "30d": "Last 30 days", all: "All time" };

  return (
    <Card className="surface-card p-5">
      <div className="flex items-start justify-between mb-4 gap-4 flex-wrap">
        <div>
          <div className="font-semibold flex items-center gap-2">
            <Globe2 className="h-4 w-4 text-primary" />
            Attendance Heatmap
          </div>
          <div className="text-xs text-muted-foreground">Geo-IP signals from logins and event check-ins · {RANGE_LABEL[range]}.</div>
        </div>
        <div className="flex items-center gap-2">
          {hover && (
            <div className="text-sm hidden sm:block">
              <span className="font-medium">{hover.name}</span>
              <span className="text-muted-foreground"> · {hover.hits} hits</span>
            </div>
          )}
          <div className="inline-flex rounded-md border border-border overflow-hidden">
            {(["7d", "30d", "all"] as Range[]).map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`px-3 py-1 text-xs font-medium transition-colors ${
                  range === r ? "bg-primary text-primary-foreground" : "bg-background hover:bg-muted"
                }`}
              >
                {r === "all" ? "All" : r}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="relative rounded-lg border border-border bg-muted/20 overflow-hidden" style={{ height: 420 }}>
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center text-muted-foreground z-10">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        )}
        <ComposableMap projectionConfig={{ scale: 140 }} width={800} height={420} style={{ width: "100%", height: "100%" }}>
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
                        hover: { fill: "hsl(var(--primary) / 0.7)", outline: "none", cursor: "pointer" },
                        pressed: { fill: "hsl(var(--primary))", outline: "none" },
                      }}
                    />
                  );
                })
              }
            </Geographies>

            {cities.map((c) => {
              const r = 3 + (c.hits / cityMax) * 7;
              return (
                <Marker key={`${c.city}-${c.country}`} coordinates={[c.lng, c.lat]} onClick={() => setSelected(c)}>
                  <circle
                    r={r}
                    fill="hsl(var(--primary))"
                    fillOpacity={0.55}
                    stroke="hsl(var(--primary-foreground))"
                    strokeWidth={0.6}
                    style={{ cursor: "pointer" }}
                  />
                </Marker>
              );
            })}
          </ZoomableGroup>
        </ComposableMap>

        {selected && (
          <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:max-w-xs rounded-lg border border-border bg-background/95 backdrop-blur p-3 shadow-lg">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-semibold flex items-center gap-1.5 text-sm">
                  <MapPin className="h-3.5 w-3.5 text-primary" />
                  {selected.city}, {selected.country}
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  {selected.hits} hit{selected.hits === 1 ? "" : "s"} · last seen {formatDistanceToNow(new Date(selected.last_seen), { addSuffix: true })}
                </div>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setSelected(null)}>×</Button>
            </div>
          </div>
        )}
      </div>

      {/* Top countries list */}
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {countries.slice(0, 6).map((r) => (
          <div key={r.country} className="flex items-center justify-between text-sm rounded-md px-3 py-2 bg-muted/30">
            <span className="truncate">{r.country}</span>
            <span className="font-mono text-xs text-muted-foreground">{r.hits}</span>
          </div>
        ))}
        {countries.length === 0 && !loading && (
          <div className="text-sm text-muted-foreground col-span-2 text-center py-4">
            No geo-IP data in this window — sign in or scan attendance to populate.
          </div>
        )}
      </div>
    </Card>
  );
}

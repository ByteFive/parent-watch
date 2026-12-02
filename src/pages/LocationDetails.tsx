import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ExternalLink, MapPin, RefreshCw, Wifi, WifiOff } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import LocationMap from "../components/LocationMap";
import { getLocation, type LocationPoint, type LocationSnapshot } from "../services/locations";
import { getChildren, type ChildSummary } from "../services/family";
import { getLocationSocket } from "../services/socket";
import { getApiErrorMessage } from "../services/api";

function newerPoint(a: LocationPoint | null, b: LocationPoint | null) {
  if (!a) return b;
  if (!b) return a;
  return new Date(b.at).getTime() >= new Date(a.at).getTime() ? b : a;
}

export default function LocationDetails() {
  const { id = "" } = useParams();
  const [snapshot, setSnapshot] = useState<LocationSnapshot | null>(null);
  const [child, setChild] = useState<ChildSummary | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [socketConnected, setSocketConnected] = useState(false);

  const refresh = useCallback(async () => {
    if (!id) return;
    setError("");
    try {
      const result = await getLocation(id);
      setSnapshot((previous) => {
        if (!previous) return result;
        return {
          ...result,
          // Evita uma resposta HTTP atrasada sobrescrever uma posição recebida pelo socket.
          current: newerPoint(previous.current, result.current),
          online: previous.online,
        };
      });
    } catch (err) {
      setError(getApiErrorMessage(err, "Não foi possível consultar a localização."));
    } finally {
      setLoading(false);
    }
  }, [id]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => {
    let cancelled = false;
    void refresh();
    getChildren()
      .then((items) => {
        if (!cancelled) setChild(items.find((item) => item.id === id) ?? null);
      })
      .catch(() => {
        if (!cancelled) setError("Não foi possível carregar os dados do dependente.");
      });
    return () => { cancelled = true; };
  }, [refresh, id]);

  useEffect(() => {
    if (!id) return;
    const socket = getLocationSocket();

    const watch = () => {
      setSocketConnected(true);
      socket.emit("location:watch", id);
    };
    const onConnect = () => watch();
    const onDisconnect = () => setSocketConnected(false);

    const onCurrent = (payload: {
      userId: string;
      online?: boolean;
      position: LocationPoint | null;
    }) => {
      if (payload.userId !== id) return;
      setSnapshot((previous) => ({
        userId: id,
        online: Boolean(payload.online),
        current: newerPoint(previous?.current ?? null, payload.position),
        lastLocations: previous?.lastLocations ?? [],
      }));
    };

    const onChanged = (payload: LocationPoint & { userId: string }) => {
      if (payload.userId !== id) return;
      setSnapshot((previous) => ({
        userId: id,
        online: true,
        current: newerPoint(previous?.current ?? null, payload),
        lastLocations: previous?.lastLocations ?? [],
      }));
    };

    const onOffline = (payload: { userId: string }) => {
      if (payload.userId !== id) return;
      setSnapshot((previous) => previous ? { ...previous, online: false } : previous);
    };

    const onLocationError = (payload: { message?: string }) => {
      setError(payload.message || "Não foi possível acompanhar a localização.");
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("location:current", onCurrent);
    socket.on("location:changed", onChanged);
    socket.on("location:offline", onOffline);
    socket.on("location:error", onLocationError);

    if (!socket.connected) socket.connect();
    else onConnect();

    return () => {
      if (socket.connected) socket.emit("location:unwatch", id);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("location:current", onCurrent);
      socket.off("location:changed", onChanged);
      socket.off("location:offline", onOffline);
      socket.off("location:error", onLocationError);
    };
  }, [id]);

  const point = snapshot?.current ?? null;
  const childName = child ? `${child.firstName} ${child.lastName}` : "Dependente";
  const mapsUrl = point ? `https://www.google.com/maps?q=${point.lat},${point.lng}` : undefined;
  const lastUpdate = point ? new Date(point.at) : null;
  const pointAgeMs = lastUpdate ? Math.max(0, Date.now() - lastUpdate.getTime()) : null;
  const isStale = pointAgeMs !== null && pointAgeMs > 2 * 60 * 1000;

  return (
    <div className="min-h-screen bg-secondary/5">
      <header className="flex items-center justify-between p-4 bg-white">
        <div className="flex items-center gap-3">
          <Link to="/" aria-label="Voltar"><ArrowLeft/></Link>
          <div><h1 className="font-bold text-lg">Localização</h1><p className="text-xs text-neutral">{childName}</p></div>
        </div>
        <button onClick={() => { setLoading(true); void refresh(); }} className="p-2 rounded-full bg-secondary/10 text-secondary" aria-label="Atualizar localização"><RefreshCw size={19}/></button>
      </header>

      {error && <p role="alert" className="m-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <main className="p-4 space-y-4">
        <section className="bg-white rounded-2xl p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 rounded-full bg-secondary/15 flex items-center justify-center text-primary text-xl font-bold">{child?.firstName?.[0]?.toUpperCase() || "?"}</div>
            <div className="flex-1">
              <h2 className="font-semibold">{childName}</h2>
              <p className={`text-sm flex items-center gap-1 ${snapshot?.online ? "text-green-700" : "text-neutral"}`}>
                {snapshot?.online ? <><Wifi size={14}/> Compartilhamento conectado</> : <><WifiOff size={14}/> Sem conexão de compartilhamento</>}
              </p>
              <p className="text-xs text-neutral">{socketConnected ? "Painel conectado ao servidor" : "Painel sem conexão com o servidor"}</p>
            </div>
          </div>
        </section>

        <section className="bg-white rounded-2xl p-5 shadow-sm space-y-3">
          <h3 className="font-semibold flex items-center gap-2"><MapPin className="text-secondary"/> Última localização conhecida</h3>
          {loading && !snapshot ? (
            <p className="text-sm text-neutral">Consultando localização...</p>
          ) : point ? (
            <>
              <LocationMap position={point} childName={childName}/>
              <p className="font-medium">{point.address || point.city || "Endereço não disponível"}</p>
              <p className="text-sm text-neutral">{point.lat.toFixed(6)}, {point.lng.toFixed(6)}</p>
              <p className="text-xs text-neutral">Recebida em: {lastUpdate?.toLocaleString("pt-BR")}</p>
              {point.accuracy != null && <p className="text-xs text-neutral">Precisão informada pelo aparelho: aproximadamente {Math.round(point.accuracy)} metros</p>}
              {isStale && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Esta posição pode estar desatualizada. O aparelho não está compartilhando uma posição recente.</p>}
              {mapsUrl && <a href={mapsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-secondary font-semibold text-sm">Abrir no Google Maps <ExternalLink size={15}/></a>}
            </>
          ) : (
            <p className="text-sm text-neutral">{loading ? "Consultando..." : "Ainda não existe uma posição recebida deste aparelho."}</p>
          )}
        </section>

        <section className="bg-white rounded-2xl p-5 shadow-sm">
          <h3 className="font-semibold mb-3">Últimos registros</h3>
          {snapshot?.lastLocations?.length ? (
            <ul className="space-y-3">
              {snapshot.lastLocations.map((item, index) => (
                <li key={`${item.at}-${index}`} className="border-l-2 border-secondary pl-3">
                  <p className="text-sm font-medium">{item.address || item.city || `${item.lat.toFixed(5)}, ${item.lng.toFixed(5)}`}</p>
                  <p className="text-xs text-neutral">{new Date(item.at).toLocaleString("pt-BR")}</p>
                  {item.accuracy != null && <p className="text-xs text-neutral">Precisão: {Math.round(item.accuracy)} m</p>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-neutral">Nenhum registro histórico foi salvo. O histórico guarda até três posições, no máximo uma por hora, e exige precisão conhecida de até 100 metros.</p>
          )}
        </section>
      </main>
    </div>
  );
}

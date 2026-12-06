import jsQR from "@/lib/jsQR";

// Detecta a rotação de um canhoto fotografado pelo QR code impresso nele.
// O QR fica sempre no mesmo lugar do canhoto: o ângulo da sua borda superior
// mostra quanto a foto está fora de prumo. Retorna 0, 90, 180 ou 270 (graus no sentido horário).
// Retorna 0 se não achar o QR. Lança erro se o navegador bloquear a leitura dos pixels (CORS).

// Tamanhos (lado maior, em px) tentados em ordem. O jsQR é sensível à escala:
// a mesma foto pode falhar em 1600px e ler bem em 900px ou 600px (testado com canhotos reais).
const SIDES_TO_TRY = [1600, 1000, 700, 500, 350];

export function detectCanhotoRotation(img) {
  const { naturalWidth: width, naturalHeight: height } = img;
  if (!width || !height) return 0;

  const longSide = Math.max(width, height);
  const tried = new Set();
  for (const maxSide of SIDES_TO_TRY) {
    const scale = Math.min(1, maxSide / longSide);
    const w = Math.round(width * scale);
    const h = Math.round(height * scale);
    const key = `${w}x${h}`;
    if (tried.has(key)) continue; // evita repetir a mesma leitura quando a foto já é pequena
    tried.add(key);

    const code = readQr(img, w, h);
    if (code) return rotationFromQr(code);
  }
  return 0;
}

function readQr(img, w, h) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  return jsQR(data, w, h, { inversionAttempts: "attemptBoth" });
}

function rotationFromQr(code) {
  const { topLeftCorner: tl, topRightCorner: tr } = code.location;
  const angle = (Math.atan2(tr.y - tl.y, tr.x - tl.x) * 180) / Math.PI;

  // Para voltar ao prumo, gira no sentido contrário ao desvio do QR
  const quarterTurns = Math.round(-angle / 90);
  return (((quarterTurns * 90) % 360) + 360) % 360;
}

// Carrega a foto numa imagem separada, com CORS, e devolve a rotação (0 se não der).
// Usa ?cors=1 para não reaproveitar a cópia em cache baixada antes sem cabeçalho CORS.
// isCurrent() diz se o usuário ainda está vendo essa foto (evita aplicar em outro canhoto).
export function autoRotateCanhoto(src, isCurrent) {
  return new Promise((resolve) => {
    if (!src) return resolve(0);
    const probe = new Image();
    probe.crossOrigin = "anonymous";
    probe.onload = () => {
      if (!isCurrent()) return resolve(0);
      try {
        const rotation = detectCanhotoRotation(probe);
        console.info("[canhoto] rotação detectada:", rotation, src);
        resolve(rotation);
      } catch (error) {
        console.warn("[canhoto] erro ao ler os pixels (CORS?):", error, src);
        resolve(0);
      }
    };
    probe.onerror = () => {
      console.warn("[canhoto] imagem de leitura não carregou (CORS?):", src);
      resolve(0);
    };
    probe.src = `${src}${src.includes("?") ? "&" : "?"}cors=1`;
  });
}

const CANHOTO_BASE = "https://files.showdepremios.cloud/tickets/";

// Gera uma miniatura do canhoto já endireitada (JPEG em data URL).
// Tenta .jpeg e .jpg, como o visualizador. Retorna null se não conseguir.
export async function renderCanhotoUpright(mirror, maxSide = 900) {
  if (!mirror) return null;
  const base = `${CANHOTO_BASE}${encodeURIComponent(String(mirror).trim())}`;
  const candidates = /\.jpe?g$/i.test(base)
    ? [base, base.replace(/\.jpeg$/i, ".jpg"), base.replace(/\.jpg$/i, ".jpeg")]
    : [base];

  for (const url of [...new Set(candidates)]) {
    const img = await loadImage(`${url}${url.includes("?") ? "&" : "?"}cors=1`);
    if (!img) continue;
    try {
      const rotation = detectCanhotoRotation(img);
      const quarter = rotation % 180 !== 0;
      const srcW = img.naturalWidth;
      const srcH = img.naturalHeight;
      const scale = Math.min(1, maxSide / Math.max(srcW, srcH));
      const w = Math.round(srcW * scale);
      const h = Math.round(srcH * scale);

      const canvas = document.createElement("canvas");
      canvas.width = quarter ? h : w;
      canvas.height = quarter ? w : h;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      return canvas.toDataURL("image/jpeg", 0.85);
    } catch (error) {
      console.warn("[canhoto] não foi possível gerar a miniatura:", error, url);
      return null;
    }
  }
  return null;
}

function loadImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

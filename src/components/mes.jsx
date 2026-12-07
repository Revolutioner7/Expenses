import React, { useState, useEffect, useMemo, useRef } from "react";
import { Sheet, BancoPicker, FormaPagoToggle, CatMark, imagenDeCategoria } from "./ui.jsx";
import { uid, eur, todayISO, nowHM, parseAmount, detectCategory, monthLabel, sortKey, stampLabel } from "../lib/utils.js";

/* ── formulario de alta ── */
export function AddExpense({ categories, learned, onAdd, onNewCategory, justCreated, bancos, masUsadoBancoId, formaPagoDefecto, formaPagoEsExplicita, onAddBanco, prefillNonce, prefillCategoryId, prefillName, formaPagoActivada }) {
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [categoryId, setCategoryId] = useState(null);
  const [touched, setTouched] = useState(false);
  const [date, setDate] = useState(todayISO());
  const [showDate, setShowDate] = useState(false);
  const [catExpanded, setCatExpanded] = useState(false);
  const [formaPago, setFormaPago] = useState(formaPagoDefecto?.formaPago || null);
  const [bancoId, setBancoId] = useState(formaPagoDefecto?.bancoId || null);
  const [mostrarPicker, setMostrarPicker] = useState(false);
  const [formaPagoExpandida, setFormaPagoExpandida] = useState(false);
  const nameRef = useRef(null);

  const guess = useMemo(
    () => (touched ? null : detectCategory(name, categories, learned)),
    [name, categories, learned, touched]
  );
  useEffect(() => {
    if (justCreated) { setCategoryId(justCreated); setTouched(true); }
  }, [justCreated]);

  useEffect(() => {
    if (!prefillNonce) return;
    setCategoryId(prefillCategoryId); setTouched(true); setName(prefillName || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefillNonce]);
  const selected = touched ? categoryId : guess || categoryId;
  const topCats = useMemo(() => {
    const base = categories.slice(0, 4);
    if (selected && !base.some((c) => c.id === selected)) {
      const elegida = categories.find((c) => c.id === selected);
      if (elegida) return [elegida, ...base.slice(0, 3)];
    }
    return base;
  }, [categories, selected]);
  useEffect(() => {
    if (selected && !topCats.some((c) => c.id === selected)) setCatExpanded(true);
  }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps
  const visibleCats = catExpanded ? categories : topCats;
  const value = parseAmount(amount);
  const valid = name.trim() && !isNaN(value) && value > 0 && selected;
  const bancoElegido = bancos?.find((b) => b.id === bancoId) || null;
  // feedback exagerado: un importe que no se entiende sacude el campo, no solo lo pone rojo
  const importeRef = useRef(null);
  const importeMal = amount.trim() !== "" && !(value > 0);
  const sacudir = () => {
    const el = importeRef.current;
    if (!el?.animate || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    el.animate([{ transform: "translateX(0)" }, { transform: "translateX(-6px)" }, { transform: "translateX(6px)" },
      { transform: "translateX(-4px)" }, { transform: "translateX(4px)" }, { transform: "translateX(0)" }],
      { duration: 380, easing: "cubic-bezier(.36,.07,.19,.97)" });
  };

  const submit = () => {
    if (!valid) return;
    onAdd({ id: uid(), name: name.trim(), amount: value, categoryId: selected, date, time: nowHM(), formaPago, bancoId: (formaPago === "banco" || formaPago === "domiciliado") ? bancoId : null });
    setName(""); setAmount(""); setCategoryId(null); setTouched(false);
    setDate(todayISO()); setShowDate(false); setCatExpanded(false);
    setFormaPago(formaPagoDefecto?.formaPago || null); setBancoId(formaPagoDefecto?.bancoId || null); setMostrarPicker(false); setFormaPagoExpandida(false);
    nameRef.current?.focus();
  };

  return (
    <div className="cg-card">
      <h2 className="cg-title">Nuevo gasto</h2>
      <div className="cg-row">
        <div className="cg-field">
          <label className="cg-lab" htmlFor="cg-name">Concepto</label>
          <input id="cg-name" ref={nameRef} className="cg-input" placeholder="Mercadona, gasolina…"
            value={name} onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()} />
        </div>
        <div style={{ width: 108 }}>
          <label className="cg-lab" htmlFor="cg-amt">Importe €</label>
          <input id="cg-amt" ref={importeRef} className={`cg-input num${importeMal ? " mal" : ""}`}
            inputMode="decimal" placeholder="0,00"
            value={amount} onChange={(e) => setAmount(e.target.value)}
            onBlur={() => { if (importeMal) sacudir(); }}
            onKeyDown={(e) => { if (e.key !== "Enter") return; if (importeMal) sacudir(); else submit(); }} />
        </div>
      </div>

      {showDate ? (
        <div style={{ marginTop: 12 }}>
          <label className="cg-lab" htmlFor="cg-date">Fecha</label>
          <input id="cg-date" type="date" className="cg-input" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      ) : (
        <button className="cg-ghost" style={{ marginTop: 12 }} onClick={() => setShowDate(true)}>
          Hoy · cambiar fecha
        </button>
      )}

      <div style={{ marginTop: 12 }}>
        <span className="cg-lab">
          Categoría
          {guess && (
            <span className="cg-guess">
              · detectada: {categories.find((c) => c.id === guess)?.name}
            </span>
          )}
        </span>
        <div className="cg-chips">
          {visibleCats.map((c) => (
            <button key={c.id} className={`cg-chip ${selected === c.id ? "on" : ""}`}
              style={{
                ...(selected === c.id ? { background: c.color } : undefined),
                ...(c.id === "gastos-periodicos-compartida" ? { padding: "10px 16px", fontSize: 14.5, fontWeight: 700 } : undefined),
              }}
              onClick={() => {
                setCategoryId(c.id); setTouched(true); setCatExpanded(false);
                if (c.id === "gastos-periodicos-compartida" && !name.trim()) setName("Gastos periódicos");
              }}>
              <span><CatMark c={c} size={16} /></span>{c.name}
            </button>
          ))}
          <button className="cg-chip add" onClick={onNewCategory}>+ Nueva</button>
        </div>
        {categories.length > 4 && (
          <div style={{ textAlign: "right", marginTop: 6 }}>
            <button className="cg-vermas" onClick={() => setCatExpanded((v) => !v)}>
              {catExpanded ? "Ver menos" : "Ver más"}
            </button>
          </div>
        )}
      </div>

      {formaPagoActivada !== false && (
      <div style={{ marginTop: 12 }}>
        <span className="cg-lab">Forma de pago</span>
        {formaPagoEsExplicita && !formaPagoExpandida ? (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 12px", borderRadius: 10, background: "var(--tint-info)", marginTop: 6 }}>
            <span style={{ fontSize: 14 }}>
              {formaPago === "efectivo" ? "Efectivo"
                : formaPago === "bizum" ? "Bizum/Transferencia"
                : formaPago === "domiciliado" ? `${bancoElegido?.name || "—"} · domiciliado`
                : bancoElegido?.name || "—"}
            </span>
            <button className="cg-vermas" onClick={() => setFormaPagoExpandida(true)}>Ver más</button>
          </div>
        ) : (
          <>
            <div style={{ marginTop: 6 }}>
              <FormaPagoToggle formaPago={formaPago}
                onEfectivo={() => { setFormaPago("efectivo"); setBancoId(null); setMostrarPicker(false); }}
                onBizum={() => { setFormaPago("bizum"); setBancoId(null); setMostrarPicker(false); }}
                onTarjeta={() => setFormaPago("banco")}
                onDomiciliado={() => setFormaPago("domiciliado")} />
            </div>
            {(formaPago === "banco" || formaPago === "domiciliado") && (
              mostrarPicker ? (
                <div style={{ marginTop: 8 }}>
                  <BancoPicker bancos={bancos || []} masUsadoId={masUsadoBancoId} selectedId={bancoId}
                    onSelect={(id) => { setBancoId(id); setMostrarPicker(false); }} onAddNuevo={onAddBanco} />
                </div>
              ) : (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 12px", borderRadius: 10, background: "var(--tint-info)", marginTop: 8 }}>
                  <span style={{ fontSize: 14 }}>{bancoElegido ? bancoElegido.name : "Elige tu banco…"}</span>
                  <button className="cg-vermas" onClick={() => setMostrarPicker(true)}>cambiar</button>
                </div>
              )
            )}
          </>
        )}
      </div>
      )}

      <button className="cg-btn" onClick={submit} disabled={!valid}>Añadir gasto</button>
    </div>
  );
}

/* ── ingresos del mes ── */
export function IncomeCard({ incomes, onAdd, monthKey, bancos, masUsadoBancoId, onAddBanco, formaPagoActivada }) {
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const hoy = todayISO();
  const fechaPorDefecto = hoy.slice(0, 7) === monthKey ? hoy : `${monthKey}-01`;
  const [date, setDate] = useState(fechaPorDefecto);
  const [showDate, setShowDate] = useState(false);
  const [formaPago, setFormaPago] = useState(null);
  const [bancoId, setBancoId] = useState(null);
  const total = incomes.reduce((s, i) => s + i.amount, 0);
  const value = parseAmount(amount);
  const valid = !isNaN(value) && value > 0;

  const submit = () => {
    if (!valid) return;
    onAdd({ id: uid(), label: label.trim() || "Ingreso", amount: value, date, formaPago, bancoId: formaPago === "banco" ? bancoId : null });
    setLabel(""); setAmount("");
    setDate(fechaPorDefecto); setShowDate(false);
    setFormaPago(null); setBancoId(null);
  };

  return (
    <div className="cg-card">
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
        <h2 className="cg-title">Recibido este mes</h2>
        <span style={{ fontFamily: "var(--mono)", fontSize: 15 }}>{eur(total)} €</span>
      </div>

      <p className="cg-hint" style={{ marginTop: 4 }}>
        {incomes.length === 0
          ? "Nómina, devoluciones, ventas… Aparecerán en Movimientos, arriba."
          : `${incomes.length} ${incomes.length === 1 ? "ingreso" : "ingresos"} anotados. Los ves y los editas en Movimientos, arriba.`}
      </p>

      <div className="cg-row" style={{ marginTop: 12 }}>
        <div className="cg-field">
          <label className="cg-lab" htmlFor="cg-ilab">Concepto</label>
          <input id="cg-ilab" className="cg-input" placeholder="Nómina, freelance…"
            value={label} onChange={(e) => setLabel(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()} />
        </div>
        <div style={{ width: 108 }}>
          <label className="cg-lab" htmlFor="cg-iamt">Importe €</label>
          <input id="cg-iamt" className="cg-input num" inputMode="decimal" placeholder="0,00"
            value={amount} onChange={(e) => setAmount(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()} />
        </div>
      </div>

      {showDate ? (
        <div style={{ marginTop: 12 }}>
          <label className="cg-lab" htmlFor="cg-idate">Fecha</label>
          <input id="cg-idate" type="date" className="cg-input" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
      ) : (
        <button className="cg-ghost" style={{ marginTop: 12 }} onClick={() => setShowDate(true)}>
          Hoy · cambiar fecha
        </button>
      )}

      {formaPagoActivada !== false && (
      <div style={{ marginTop: 12 }}>
        <span className="cg-lab">¿Dónde se recibió? (opcional)</span>
        <div className="cg-toggle" style={{ marginTop: 6 }}>
          <button className={formaPago === "efectivo" ? "on" : ""}
            onClick={() => { setFormaPago(formaPago === "efectivo" ? null : "efectivo"); setBancoId(null); }}>Efectivo</button>
          <button className={formaPago === "banco" ? "on" : ""}
            onClick={() => setFormaPago(formaPago === "banco" ? null : "banco")}>Cuenta bancaria</button>
        </div>
        {formaPago === "banco" && (
          <div style={{ marginTop: 8 }}>
            <BancoPicker bancos={bancos || []} masUsadoId={masUsadoBancoId} selectedId={bancoId} onSelect={setBancoId} onAddNuevo={onAddBanco} />
          </div>
        )}
      </div>
      )}

      <button className="cg-btn" style={{ marginTop: 12 }} onClick={submit} disabled={!valid}>Añadir ingreso</button>
    </div>
  );
}

/* ── gráfico de queso ── */
export function Donut({ slices, total, onPick }) {
  const [hover, setHover] = useState(null);
  const R = 68, SW = 27, C = 2 * Math.PI * R;
  const active = slices.find((s) => s.id === hover);
  let acc = 0;
  const arcs = slices.map((s) => {
    const frac = s.total / total;
    const start = acc;
    acc += frac;
    return { ...s, frac, start };
  });

  return (
    <div className="cg-donut">
      <svg viewBox="0 0 200 200" role="img"
        aria-label={`Reparto del gasto: ${arcs.map((a) => `${a.name} ${Math.round(a.frac * 100)}%`).join(", ")}`}>
        <circle cx="100" cy="100" r={R} fill="none" stroke="var(--track)" strokeWidth={SW} />
        <g transform="rotate(-90 100 100)">
          {arcs.map((a) => {
            const len = Math.max(a.frac * C - (slices.length > 1 ? 1.6 : 0), 0.8);
            return (
              <circle key={a.id} className="cg-slice" cx="100" cy="100" r={R} fill="none"
                stroke={a.color} strokeWidth={hover === a.id ? SW + 6 : SW}
                strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-a.start * C}
                opacity={hover && hover !== a.id ? 0.32 : 1}
                onMouseEnter={() => setHover(a.id)} onMouseLeave={() => setHover(null)}
                onClick={() => onPick(a.id)} />
            );
          })}
        </g>
        {arcs.filter((a) => a.frac >= 0.07).map((a) => {
          const ang = (a.start + a.frac / 2) * 2 * Math.PI - Math.PI / 2;
          return (
            <text key={a.id} className="cg-dpct" x={100 + R * Math.cos(ang)}
              y={100 + R * Math.sin(ang) + 3.2} textAnchor="middle">
              {Math.round(a.frac * 100)}%
            </text>
          );
        })}
        {/* la cifra se encoge si no cabe en el hueco del anillo (unas 92 unidades útiles; la letra es monoespaciada, ~0,6 em por carácter) */}
        {(() => {
          const txt = `${eur(active ? active.total : total)} €`;
          const tam = Math.min(19, 92 / (txt.length * 0.6));
          return <text className="cg-dnum" x="100" y={active ? 95 : 97} textAnchor="middle" style={{ fontSize: tam }}>{txt}</text>;
        })()}
        <text className="cg-dlab" x="100" y={active ? 111 : 113} textAnchor="middle">
          {active ? active.name.slice(0, 20) : "gastado"}
        </text>
      </svg>
    </div>
  );
}

/* ── desglose de una categoría ── */
export function CategoryDetail({ category, monthKey, months, onClose, onPickExpense }) {
  const [scope, setScope] = useState("mes");
  const groups = useMemo(() => {
    const keys = scope === "mes" ? [monthKey] : Object.keys(months).sort().reverse();
    const out = [];
    for (const k of keys) {
      const list = (months[k]?.expenses || [])
        .filter((e) => e.categoryId === category.id)
        .sort((a, b) => sortKey(b).localeCompare(sortKey(a)));
      if (list.length) out.push([k, list]);
    }
    return out;
  }, [scope, monthKey, months, category.id]);

  const all = groups.flatMap(([, l]) => l);
  const total = all.reduce((s, e) => s + e.amount, 0);

  return (
    <Sheet title={imagenDeCategoria(category) ? category.name : `${category.emoji} ${category.name}`} onClose={onClose}>
      <div className="cg-toggle">
        <button className={scope === "mes" ? "on" : ""} onClick={() => setScope("mes")}>
          {monthLabel(monthKey)}
        </button>
        <button className={scope === "todo" ? "on" : ""} onClick={() => setScope("todo")}>
          Todo el historial
        </button>
      </div>

      <div className="cg-stats" style={{ marginTop: 12 }}>
        <div className="cg-stat"><span className="cg-eyebrow">Total</span><b>{eur(total)} €</b></div>
        <div className="cg-stat"><span className="cg-eyebrow">Gastos</span><b>{all.length}</b></div>
        <div className="cg-stat"><span className="cg-eyebrow">Media</span><b>{eur(all.length ? total / all.length : 0)} €</b></div>
      </div>

      {all.length === 0 ? (
        <p className="cg-empty">Nada anotado en esta categoría todavía.</p>
      ) : (
        groups.map(([k, list]) => (
          <div key={k}>
            {scope === "todo" && (
              <div className="cg-day" style={{ display: "flex", justifyContent: "space-between" }}>
                <span>{monthLabel(k)}</span>
                <span>{eur(list.reduce((s, e) => s + e.amount, 0))} €</span>
              </div>
            )}
            {list.map((e) => (
              <button key={e.id} className="cg-item" onClick={() => onPickExpense(e)}>
                <div className="cg-badge" style={{ background: category.color + "22" }}><CatMark c={category} size={18} /></div>
                <div style={{ minWidth: 0 }}>
                  <div className="cg-name">{e.name}</div>
                  <div className="cg-meta">{stampLabel(e)}</div>
                </div>
                <span className="cg-amt">−{eur(e.amount)} €</span>
              </button>
            ))}
          </div>
        ))
      )}
      <p className="cg-hint" style={{ marginTop: 14, marginBottom: 0 }}>Toca un gasto para editarlo o borrarlo.</p>
    </Sheet>
  );
}

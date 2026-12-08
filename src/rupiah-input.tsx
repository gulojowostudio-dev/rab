import {useLayoutEffect, useRef, useState} from "react";
import type {ChangeEvent, ClipboardEvent} from "react";
import {formatRupiah, normalizeRupiah, parseRupiahPaste, rupiahCaret, stripRupiahGrouping} from "./currency";

export function RupiahInput({label, value, onChange}: {label: string; value: string; onChange: (value: string) => void}) {
  const display = formatRupiah(value);
  const input = useRef<HTMLInputElement>(null);
  const pendingCaret = useRef<number | null>(null);
  const [, refresh] = useState(0);

  useLayoutEffect(() => {
    if (pendingCaret.current === null) return;
    input.current?.setSelectionRange(pendingCaret.current, pendingCaret.current);
    pendingCaret.current = null;
  });

  function update(raw: string, position: number) {
    const candidate = raw.startsWith(".") ? "0" + raw : raw;
    const normalized = normalizeRupiah(candidate);
    if (normalized === null) return;
    pendingCaret.current = rupiahCaret(formatRupiah(normalized), position + normalized.length - raw.length);
    if (normalized !== value) onChange(normalized);
    else refresh(count => count + 1);
  }

  function edit(event: ChangeEvent<HTMLInputElement>) {
    const typed = event.currentTarget.value;
    const caret = event.currentTarget.selectionStart ?? typed.length;
    const change = event.nativeEvent as InputEvent;
    const before = stripRupiahGrouping(display);
    let raw = stripRupiahGrouping(typed);
    let position = stripRupiahGrouping(typed.slice(0, caret)).length;
    if (change.data === "." && change.inputType === "insertText" && !raw.includes(".")) {
      raw = raw.slice(0, position) + "." + raw.slice(position);
      position++;
    } else if (raw === before && typed !== display && change.inputType?.startsWith("delete")) {
      // Removing a separator also removes the adjacent digit in the deletion direction.
      const index = change.inputType === "deleteContentBackward" ? position - 1 : position;
      if (index >= 0) {
        raw = raw.slice(0, index) + raw.slice(index + 1);
        position = index;
      }
    }
    update(raw, position);
  }

  function paste(event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();
    const pasted = parseRupiahPaste(event.clipboardData.getData("text"));
    if (pasted === null || pasted === "") return;
    const {selectionStart, selectionEnd} = event.currentTarget;
    const start = stripRupiahGrouping(display.slice(0, selectionStart ?? 0)).length;
    const end = stripRupiahGrouping(display.slice(0, selectionEnd ?? 0)).length;
    const raw = stripRupiahGrouping(display);
    update(raw.slice(0, start) + pasted + raw.slice(end), start + pasted.length);
  }

  return <label>{label}<input ref={input} inputMode="decimal" value={display} placeholder="0" onChange={edit} onPaste={paste}/></label>;
}

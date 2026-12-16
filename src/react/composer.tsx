import {
  type FormHTMLAttributes,
  type ForwardRefExoticComponent,
  forwardRef,
  type KeyboardEvent,
  type ReactNode,
  type RefAttributes,
  useEffect,
  useRef,
  useState,
} from "react";
import { busy, type ComposerActions, useChatContext } from "./context";
import { Icon } from "./icons";
import { revokeObjectUrl } from "./object-url";
import { useChat } from "./use-chat";

export type AttachmentOptions = { accept?: string; max?: number };

export type ComposerProps = Omit<FormHTMLAttributes<HTMLFormElement>, "children"> & {
  /** Off by default. `true` uses image/*, at most 4. */
  attachments?: boolean | AttachmentOptions;
  /** Buttons drawn before attach and send, such as an emoji or GIF picker. */
  tools?: ReactNode;
};

type Chosen = { file: File; url?: string };

const DEFAULT_ACCEPT = "image/*";
const DEFAULT_MAX = 4;

const supportsFieldSizing = (): boolean =>
  typeof CSS !== "undefined" && CSS.supports?.("field-sizing", "content") === true;

function grow(el: HTMLTextAreaElement): void {
  if (supportsFieldSizing()) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}

function accepts(file: File, accept: string): boolean {
  const type = file.type.toLowerCase();
  return accept.split(",").some((part) => {
    const token = part.trim().toLowerCase();
    if (token === "" || token === "*/*") return true;
    if (token.endsWith("/*")) return type.startsWith(token.slice(0, -1));
    if (token.startsWith(".")) return file.name.toLowerCase().endsWith(token);
    return type === token;
  });
}

function createUrl(file: File): string | undefined {
  if (!file.type.startsWith("image/")) return undefined;
  if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") return undefined;
  return URL.createObjectURL(file);
}

export const Composer: ForwardRefExoticComponent<ComposerProps & RefAttributes<HTMLFormElement>> =
  forwardRef<HTMLFormElement, ComposerProps>(function Composer(
    { attachments, onSubmit, tools, ...rest },
    ref,
  ) {
    const { chat, labels, previews, composer } = useChatContext();
    const isBusy = useChat(chat, busy);
    const input = useRef<HTMLTextAreaElement | null>(null);
    const fileInput = useRef<HTMLInputElement | null>(null);
    const [chosen, setChosen] = useState<Chosen[]>([]);
    const chosenRef = useRef(chosen);
    chosenRef.current = chosen;
    // Closes the window between a submit and React re-rendering the busy state.
    const locked = useRef(false);

    const options = attachments ? (attachments === true ? {} : attachments) : null;
    const accept = options?.accept ?? DEFAULT_ACCEPT;
    const max = options?.max ?? DEFAULT_MAX;

    // Previews that were never sent belong to the composer, so they die with it.
    useEffect(
      () => () => {
        for (const item of chosenRef.current) revokeObjectUrl(item.url);
      },
      [],
    );

    const add = (files: File[]) => {
      const fresh = files.filter((f) => accepts(f, accept));
      const room = Math.max(0, max - chosen.length);
      if (room === 0 || fresh.length === 0) return;
      setChosen([
        ...chosen,
        ...fresh.slice(0, room).map((file) => ({ file, url: createUrl(file) })),
      ]);
    };

    const remove = (index: number) => {
      const item = chosen[index];
      if (!item) return;
      revokeObjectUrl(item.url);
      setChosen(chosen.filter((_, i) => i !== index));
    };

    const insert = (text: string) => {
      const el = input.current;
      if (!el) return;
      const at = el.selectionStart ?? el.value.length;
      const end = el.selectionEnd ?? at;
      el.value = el.value.slice(0, at) + text + el.value.slice(end);
      const caret = at + text.length;
      if (typeof el.setSelectionRange === "function") el.setSelectionRange(caret, caret);
      grow(el);
    };

    const setDraft = (text: string) => {
      const el = input.current;
      if (!el) return;
      el.value = text;
      grow(el);
    };

    const actions: ComposerActions = {
      insert,
      addFiles: add,
      sendAttachment: (attachment, text = "") => {
        if (busy(chat.getState())) return;
        chat.send(text, [attachment]);
      },
      focus: () => input.current?.focus(),
      getDraft: () => input.current?.value ?? "",
      setDraft,
    };
    // A fresh set of closures per render, so tools always see the current draft and files.
    useEffect(() => {
      composer.current = actions;
      return () => {
        composer.current = null;
      };
    });

    const submit = () => {
      const el = input.current;
      if (!el || locked.current || busy(chat.getState())) return;
      const text = el.value.trim();
      const files = chosen.map((c) => c.file);
      if (text === "" && files.length === 0) return;
      locked.current = true;
      queueMicrotask(() => {
        locked.current = false;
      });
      const before = chat.getState().messages.length;
      if (files.length) chat.send(text, files);
      else chat.send(text);
      const user =
        chat.getState().messages.length > before ? chat.getState().messages[before] : null;
      // A subscriber may have started a new run during that notification; keep the draft then.
      if (!user) return;
      // The message owns these URLs now; the root revokes them with the message.
      for (const [i, attachment] of (user.attachments ?? []).entries()) {
        const url = chosen[i]?.url;
        if (url && attachment.type.startsWith("image/")) previews.set(attachment.id, url);
      }
      el.value = "";
      grow(el);
      setChosen([]);
    };

    const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
      // keyCode 229 is Safari's Enter that confirms an IME candidate, reported after compositionend.
      if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      submit();
    };

    // With tools the clip joins their row, sized and styled like them; alone it keeps its place.
    const attach = (
      <button
        type="button"
        data-widgo-attach=""
        aria-label={labels.attach}
        onClick={() => fileInput.current?.click()}
      >
        <Icon
          d="M20 11.5 12 19.5a5 5 0 0 1-7-7l8-8a3.5 3.5 0 0 1 5 5l-8 8a2 2 0 0 1-3-3l7.5-7.5"
          size={18}
        />
      </button>
    );

    return (
      <form
        {...rest}
        ref={ref}
        data-widgo-composer=""
        onSubmit={(e) => {
          onSubmit?.(e);
          if (e.defaultPrevented) return;
          e.preventDefault();
          submit();
        }}
      >
        {options && chosen.length > 0 && (
          <ul data-widgo-attachments-preview="">
            {chosen.map((item, i) => (
              <li
                key={`${item.file.name}:${item.file.lastModified}:${item.file.size}`}
                data-widgo-attachment=""
              >
                {item.url ? (
                  <img src={item.url} alt="" />
                ) : (
                  <span data-widgo-attachment-name="">{item.file.name}</span>
                )}
                <button
                  type="button"
                  data-widgo-attachment-remove=""
                  aria-label={labels.remove.replace("{name}", item.file.name)}
                  onClick={() => remove(i)}
                >
                  <span aria-hidden="true">×</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <textarea
          ref={input}
          data-widgo-input=""
          rows={1}
          aria-label={labels.placeholder}
          placeholder={labels.placeholder}
          onKeyDown={onKeyDown}
          onInput={(e) => grow(e.currentTarget)}
          onPaste={(e) => {
            if (!options) return;
            const files = [...(e.clipboardData?.files ?? [])];
            if (!files.some((f) => accepts(f, accept))) return;
            e.preventDefault();
            add(files);
          }}
        />
        {tools ? (
          <div data-widgo-tools="">
            {tools}
            {options ? attach : null}
          </div>
        ) : null}
        {options && (
          <>
            <input
              ref={fileInput}
              type="file"
              multiple
              hidden
              accept={accept}
              onChange={(e) => {
                const el = e.currentTarget;
                add([...(el.files ?? [])]);
                el.value = "";
              }}
            />
            {tools ? null : attach}
          </>
        )}
        <button
          type={isBusy ? "button" : "submit"}
          data-widgo-send=""
          aria-label={isBusy ? labels.stop : labels.send}
          onClick={isBusy ? () => chat.stop() : undefined}
        >
          {isBusy ? (
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor">
              <rect x="6" y="6" width="12" height="12" rx="2.5" />
            </svg>
          ) : (
            // Stroked like the header icons, not a filled block arrow.
            <Icon d="M12 19V5M5.5 11.5 12 5l6.5 6.5" size={18} strokeWidth={2.25} />
          )}
        </button>
      </form>
    );
  });

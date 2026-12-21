import { Vim } from "@replit/codemirror-vim";
import type { ClipboardAdapter } from "./options.ts";

/**
 * Wires codemirror-vim's `+` register to the host clipboard.
 *
 * codemirror-vim calls `navigator.clipboard` directly, which is unreliable in
 * WebKitGTK. It also leaves plain `p` on the internal unnamed register. Here
 * the unnamed register shares state with `+`, and `p`/`P` read `+`, so yanks,
 * deletes and external copies all paste through the same path.
 */
export const attachVimClipboard = (
  clipboard: ClipboardAdapter,
): (() => void) => {
  const controller = Vim.getVimGlobalState_().registerController;
  const plus = controller.getRegister("+");
  const originalSetText = plus.setText.bind(plus);
  const originalUnnamed = controller.unnamedRegister;
  const originalQuote = controller.registers['"'];

  const write = (text: string): void => {
    void clipboard.writeText(text).catch(() => undefined);
  };

  plus.setText = (text, linewise, blockwise) => {
    originalSetText(text, linewise, blockwise);
    write(text ?? "");
  };

  controller.unnamedRegister = plus;
  controller.registers['"'] = plus;

  const bridge = {
    readText: async () => {
      try {
        const text = await clipboard.readText();
        if (text !== plus.toString()) {
          plus.linewise = false;
          plus.blockwise = false;
        }
        return text;
      } catch {
        return "";
      }
    },
    writeText: (text: string) =>
      clipboard.writeText(text).catch(() => undefined),
  };

  const hasNavigator = typeof navigator !== "undefined";
  const originalClipboard = hasNavigator
    ? Object.getOwnPropertyDescriptor(navigator, "clipboard")
    : undefined;
  if (hasNavigator) {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: bridge,
    });
  }

  Vim.noremap("p", '"+p', "normal");
  Vim.noremap("P", '"+P', "normal");
  Vim.noremap("p", '"+p', "visual");
  Vim.noremap("P", '"+P', "visual");

  return () => {
    Vim.unmap("p", "normal");
    Vim.unmap("P", "normal");
    Vim.unmap("p", "visual");
    Vim.unmap("P", "visual");
    plus.setText = originalSetText;
    controller.unnamedRegister = originalUnnamed;
    controller.registers['"'] = originalQuote;
    if (hasNavigator) {
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        Reflect.deleteProperty(navigator, "clipboard");
      }
    }
  };
};

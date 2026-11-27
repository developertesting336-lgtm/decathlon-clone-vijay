import React, { useEffect, useRef } from "react";
import {
  MdFormatBold,
  MdFormatClear,
  MdFormatItalic,
  MdFormatListBulleted,
  MdFormatListNumbered,
  MdFormatUnderlined,
  MdLink,
} from "react-icons/md";

const RichTextEditor = ({
  value = "",
  onChange,
  placeholder = "Enter product description...",
}) => {
  const editorRef = useRef(null);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (el.innerHTML !== (value || "")) {
      el.innerHTML = value || "";
    }
  }, [value]);

  const execCmd = (command, cmdValue = null) => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    document.execCommand(command, false, cmdValue);
    if (onChange) {
      onChange(el.innerHTML);
    }
  };

  const handleInsertLink = () => {
    const url = window.prompt("Enter link URL (https://...)");
    if (!url) return;
    const trimmed = url.trim();
    if (/^https?:\/\//i.test(trimmed)) {
      execCmd("createLink", trimmed);
    }
  };

  return (
    <div className="rte-container">
      <div className="rte-toolbar" role="toolbar" aria-label="Formatting options">
        <button
          type="button"
          className="rte-btn"
          title="Bold"
          onMouseDown={(e) => {
            e.preventDefault();
            execCmd("bold");
          }}
        >
          <MdFormatBold />
        </button>
        <button
          type="button"
          className="rte-btn"
          title="Italic"
          onMouseDown={(e) => {
            e.preventDefault();
            execCmd("italic");
          }}
        >
          <MdFormatItalic />
        </button>
        <button
          type="button"
          className="rte-btn"
          title="Underline"
          onMouseDown={(e) => {
            e.preventDefault();
            execCmd("underline");
          }}
        >
          <MdFormatUnderlined />
        </button>
        <span className="rte-divider" />
        <button
          type="button"
          className="rte-btn"
          title="Bullet List"
          onMouseDown={(e) => {
            e.preventDefault();
            execCmd("insertUnorderedList");
          }}
        >
          <MdFormatListBulleted />
        </button>
        <button
          type="button"
          className="rte-btn"
          title="Numbered List"
          onMouseDown={(e) => {
            e.preventDefault();
            execCmd("insertOrderedList");
          }}
        >
          <MdFormatListNumbered />
        </button>
        <button
          type="button"
          className="rte-btn"
          title="Insert Link"
          onMouseDown={(e) => {
            e.preventDefault();
            handleInsertLink();
          }}
        >
          <MdLink />
        </button>
        <span className="rte-divider" />
        <button
          type="button"
          className="rte-btn"
          title="Clear Formatting"
          onMouseDown={(e) => {
            e.preventDefault();
            execCmd("removeFormat");
          }}
        >
          <MdFormatClear />
        </button>
      </div>

      <div
        ref={editorRef}
        className="rte-editor"
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onInput={(e) => {
          if (onChange) {
            onChange(e.currentTarget.innerHTML);
          }
        }}
      />
    </div>
  );
};

export const stripHtmlTags = (html = "") =>
  String(html)
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .trim();

export default RichTextEditor;

import type { ReactNode } from "react";
import { BsExclamationTriangleFill, BsInfoCircleFill } from "react-icons/bs";

export function Notice({ title, bad = false, children }: {
  title?: string;
  bad?: boolean;
  children?: ReactNode;
}) {
  const Icon = bad ? BsExclamationTriangleFill : BsInfoCircleFill;
  return (
    <div className={`notice ${bad ? "bad" : ""}`} role="status">
      <Icon aria-hidden />
      <div>
        {title && <b>{title}</b>}
        {children}
      </div>
    </div>
  );
}

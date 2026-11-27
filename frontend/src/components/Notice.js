import IconNote from "./IconNote";

export default function Notice({ children, type = "info" }) {
  return <IconNote type={type}>{children}</IconNote>;
}

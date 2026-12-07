export type DateFieldProps = {
  /** yyyy-MM-dd, or '' when empty. */
  value: string;
  /** Receives yyyy-MM-dd. */
  onChange: (iso: string) => void;
  label?: string;
  min?: string;
  max?: string;
  testID?: string;
};

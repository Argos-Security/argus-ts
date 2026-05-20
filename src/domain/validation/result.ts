export interface SDKValidationViolation {
  type:     string;
  field?:   string;
  message:  string;
  severity: number;
}

export interface SDKValidationResult {
  valid:         boolean;
  route_matched: boolean;
  matched_path?: string;
  violations:    SDKValidationViolation[];
}

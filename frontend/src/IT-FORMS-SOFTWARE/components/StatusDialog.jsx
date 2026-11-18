import React from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
} from "@mui/material";

const StatusDialog = ({
  open,
  onClose,
  title,
  message,
  severity = "success",
  extra,
  zIndex = 3000,
}) => {
  const titleColor =
    severity === "error" ? "error.main" : "success.main";

  return (
    <Dialog open={open} onClose={onClose} sx={{ zIndex }}>
      <DialogTitle sx={{ color: titleColor, fontWeight: 700 }}>
        {title}
      </DialogTitle>
      <DialogContent>
        <Typography>{message}</Typography>
        {extra}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>OK</Button>
      </DialogActions>
    </Dialog>
  );
};

export default StatusDialog;

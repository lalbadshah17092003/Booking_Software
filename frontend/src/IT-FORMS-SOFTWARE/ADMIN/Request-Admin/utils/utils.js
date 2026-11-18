// utils.js - Add this function
export const formatAssetDetails = (owner) => {
  if (!owner) return '';
  
  // For asset requests
  if (owner.assetRequest) {
    const assets = [];
    if (owner.assetRequest.laptop) assets.push('Laptop');
    if (owner.assetRequest.desktop) assets.push('Desktop');
    if (owner.assetRequest.printer) assets.push('Printer');
    if (owner.assetRequest.monitor) assets.push('Monitor');
    if (owner.assetRequest.storage) assets.push('Storage');
    if (owner.assetRequest.other) assets.push(owner.assetRequest.otherText || 'Other');
    
    return assets.length > 0 ? assets.join(', ') : 'No assets specified';
  }
  
  // For access requests
  const accessTypes = [];
  if (owner.windowId) accessTypes.push('Windows');
  if (owner.emailId) accessTypes.push('Email');
  if (owner.internetId) accessTypes.push('Internet');
  if (owner.internalAccess) accessTypes.push('Internal');
  if (owner.otherDomainAccess) accessTypes.push('Other Domain');
  
  // Add folder info
  if (owner.folders && owner.folders.length > 0) {
    const folderCount = owner.folders.length;
    accessTypes.push(`${folderCount} folder${folderCount > 1 ? 's' : ''}`);
  }
  
  return accessTypes.length > 0 ? accessTypes.join(', ') : 'No access specified';
};

// Get assigned ID helper
export const getAssignedId = (owner, type) => {
  switch(type) {
    case 'windows': return owner.assignedWindowsId || '-';
    case 'email': return owner.assignedEmailId || '-';
    case 'internet': return owner.assignedInternetId || '-';
    case 'internal': return owner.assignedInternalEmailId || '-';
    case 'otherdomain': return owner.assignedOtherDomainId || '-';
    default: return '-';
  }
};

// Get status badge class
export const getStatusClass = (status) => {
  if (!status) return "CD-status-default";
  const normalized = status.toLowerCase().replace(/\s+/g, '-');
  return `CD-status-${normalized}`;
};

// Get user initials
export const getUserInitials = (firstName, lastName) => {
  const first = firstName ? firstName[0].toUpperCase() : '';
  const last = lastName ? lastName[0].toUpperCase() : '';
  return first + last;
};
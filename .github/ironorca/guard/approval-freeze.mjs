// An upstream update (basis.commit changes) may only remove approvals; it never adds or edits one.
export const approvalEntries = (register) =>
  (Array.isArray(register?.approved_inherited_edits)
    ? register.approved_inherited_edits
    : []
  ).filter((entry) => entry && typeof entry === 'object')

const sameIds = (a, b) =>
  Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((id, index) => id === b[index])
    : a === b

const sameApproval = (a, b) =>
  a.path === b.path &&
  a.base_blob_id === b.base_blob_id &&
  a.owner_record === b.owner_record &&
  sameIds(a.approved_blob_ids, b.approved_blob_ids)

export function checkApprovalFreeze(register, baseRegister) {
  const usable = baseRegister && typeof baseRegister === 'object' && !Array.isArray(baseRegister)
  if (!usable || baseRegister.basis?.commit === register?.basis?.commit) {
    return []
  }
  const baseEntries = approvalEntries(baseRegister)
  return approvalEntries(register)
    .filter((entry) => !baseEntries.some((baseEntry) => sameApproval(entry, baseEntry)))
    .map((entry) => ({
      check: 'inherited-unchanged',
      path: String(entry.path),
      message:
        'approval changed in an update (basis.commit changes): entries may only be removed; drop it here and re-approve in a later pull request'
    }))
}

export function checkApprovalFreezeFromViews({ register, baseView, registerPath, parseYaml }) {
  const baseText = baseView ? baseView.read(registerPath) : null
  if (baseText === null) {
    return []
  }
  let baseRegister
  try {
    baseRegister = parseYaml(baseText.replace(/^﻿/, ''))
  } catch {
    return []
  }
  return checkApprovalFreeze(register, baseRegister)
}

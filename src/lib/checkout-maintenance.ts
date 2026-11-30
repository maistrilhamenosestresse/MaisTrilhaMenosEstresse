export const CHECKOUT_MAINTENANCE_MESSAGE = "As compras e os pagamentos estão temporariamente em manutenção. Volte em breve.";
export function checkoutMaintenanceEnabled() { return process.env.CHECKOUT_MAINTENANCE === "true"; }

import { runAuthorizedAdminScenarios, runSyntheticAdminSecurity } from "./admin-agent";
import { runSyntheticClient } from "./client-agent";
import { runDeliveryPacingScenarios, runIsolatedFinanceScenarios } from "./finance-agent";
import { runEffectiveDeliveryQueue } from "./delivery-agent";
import { syntheticProfiles } from "./profiles";
import { writeReports } from "./reporter";

export async function runIvaTestRunner(clientCount = 50) {
  const started = performance.now();
  const profiles = syntheticProfiles(clientCount);
  const conversations = [];
  for (let offset = 0; offset < profiles.length; offset += 5) {
    conversations.push(...await Promise.all(profiles.slice(offset, offset + 5).map(runSyntheticClient)));
  }
  const effectiveDelivery = await runEffectiveDeliveryQueue();
  const authorizedAdmins = await runAuthorizedAdminScenarios();
  return writeReports([...conversations.flat(), ...runSyntheticAdminSecurity(), ...authorizedAdmins, ...runIsolatedFinanceScenarios(), ...runDeliveryPacingScenarios(), ...effectiveDelivery], started);
}

# IVa Test Runner

Executa 50 conversas sintéticas pelo supervisor real, com agenda real em modo somente leitura. O adaptador marca as identidades fictícias como verificadas apenas dentro do processo de teste; elas não são persistidas. Não usa o WA-AKG para entrega, não cria identidade, reserva, checkout, pagamento ou campanha real. Etapas que exigem esses recursos são `BLOCKED`.

O relatório separa `real_read_only`, `isolated_simulation` e `safety_block`. A avaliação combina resultado funcional com critérios determinísticos de resposta direta, concisão, repetição e linguagem robótica. Os testes administrativos e financeiros isolados não comprovam integração externa ou banco de homologação.

Cobertura adicional: 50 consultas administrativas autorizadas, 5 acessos sem autorização, 10 casos de sessão (replay, identidade, expiração, permissão e revogação), 10 estados financeiros simulados e 5 políticas de ritmo de entrega.

```powershell
npm.cmd run iva:test-runner
```

Resultados em `tools/iva-test-runner/results/`: `IVA_TEST_REPORT.html`, `IVA_TEST_REPORT.json`, `IVA_TEST_TRANSCRIPTS.json` e `IVA_TEST_FAILURES.md`.

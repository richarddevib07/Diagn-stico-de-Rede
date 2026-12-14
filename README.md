# Diagn-stico-de-Rede

CLI que consulta os endereços IPv4 de um domínio e faz uma única requisição HTTPS para verificar se o servidor responde. Exibe o status HTTP, o tempo de resposta e as informações do sistema no terminal. Não mede perda de pacotes.

## Executar

Com Node.js 22 ou mais recente, execute `node script.js` e digite um domínio, como `example.com`. Também é possível colar uma URL HTTP ou HTTPS: o caminho é ignorado e o teste usa HTTPS.

Cada execução que conclui o diagnóstico salva um arquivo diferente em `reports/` no diretório atual.

## Testar

Execute `npm test`. Não é necessário instalar dependências.

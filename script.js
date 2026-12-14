
const readline = require("readline");
const dns = require("dns").promises;
const https = require("https");
const os = require("os");
const fs = require("fs");
const { randomUUID } = require("crypto");
const { domainToASCII } = require("url");

const terminal = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function perguntar(texto) {
    return new Promise(resolve => {
        const aoFechar = () => resolve(null);

        terminal.once("close", aoFechar);
        terminal.question(texto, resposta => {
            terminal.removeListener("close", aoFechar);
            resolve(resposta);
        });
    });
}

function normalizarEndereco(texto) {
    const entrada = texto.trim();
    if (/[\s\\]/.test(entrada)) return null;

    const endereco = entrada.replace(/^https?:\/\//i, "").split(/[/?#]/, 1)[0];
    const partes = /^([^:@%]+)(?::(\d{1,5}))?$/.exec(endereco);
    if (!partes) return null;

    const [, host, porta] = partes;
    const dominio = domainToASCII(host);
    const nome = dominio.replace(/\.$/, "");
    const rotuloValido = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

    if (nome.length > 253 || !nome.split(".").every(rotulo => rotuloValido.test(rotulo))) return null;
    if (/^[\d.]+$/.test(dominio) && dominio !== host) return null;
    if (porta && (Number(porta) < 1 || Number(porta) > 65535)) return null;

    return { dominio, destino: dominio + (porta ? ":" + porta : "") };
}

function testarConexao(url) {
    return new Promise(resolve => {
        const inicio = Date.now();

        const requisicao = https.get(url, resposta => {
            const tempo = Date.now() - inicio;

            resposta.resume();

            resolve({
                conectado: true,
                status: resposta.statusCode,
                tempo
            });
        });

        requisicao.setTimeout(5000, () => {
            requisicao.destroy();
            resolve({ conectado: false });
        });

        requisicao.on("error", () => {
            resolve({ conectado: false });
        });
    });
}

async function analisarRede() {
    console.log("\n========== NETGUARD ==========");
    console.log("       DIAGNÓSTICO DE REDE");
    console.log("==============================\n");

    const entrada = await perguntar(
        "Digite um domínio (ex: google.com): "
    );

    if (entrada === null) {
        console.log("\nNenhum domínio informado.");
        return;
    }
    terminal.close();

    const endereco = normalizarEndereco(entrada);
    if (!endereco) {
        console.error("\nDomínio inválido. Informe um domínio válido (ex: google.com).");
        process.exitCode = 1;
        return;
    }

    const { dominio, destino } = endereco;
    const resultados = [];

    console.log("\n[1] Consultando DNS...");

    try {
        const ips = await dns.resolve4(dominio);

        console.log("IP encontrado:", ips.join(", "));

        resultados.push("IP: " + ips.join(", "));
    } catch (erro) {
        console.log("Não foi possível consultar o DNS.");

        resultados.push("Falha na consulta DNS");
    }

    console.log("\n[2] Testando conexão HTTPS...");

    const resultado = await testarConexao("https://" + destino);

    if (resultado.conectado) {
        console.log("Status HTTP:", resultado.status);
        console.log("Tempo de resposta:", resultado.tempo + " ms");

        resultados.push("Status HTTP: " + resultado.status);
        resultados.push("Tempo: " + resultado.tempo + " ms");
    } else {
        console.log("Não foi possível estabelecer conexão.");

        resultados.push("Falha na conexão HTTPS");
    }

    console.log("\n[3] Informações do computador...");

    console.log("Sistema:", os.type());
    console.log("Plataforma:", os.platform());
    console.log("Arquitetura:", os.arch());

    console.log("\n========== RESULTADO ==========");
    console.log("Domínio:", destino);

    resultados.forEach(item => console.log(item));

    const agora = new Date();
    const relatorio = `
NETGUARD - RELATÓRIO DE REDE
Data: ${agora.toLocaleString("pt-BR")}
Domínio: ${destino}

${resultados.join("\n")}
`;

    const data = agora.toISOString().replace(/[:.]/g, "-");
    const arquivo = `reports/relatorio-${data}-${randomUUID()}.txt`;

    try {
        fs.mkdirSync("reports", { recursive: true });
        fs.writeFileSync(arquivo, relatorio, { flag: "wx" });
    } catch (erro) {
        console.error("\nNão foi possível salvar o relatório em reports/:", erro.message);
        process.exitCode = 1;
        return;
    }

    console.log("\nRelatório salvo em " + arquivo);

    console.log("\n========== FINALIZADO ==========");
}

analisarRede();

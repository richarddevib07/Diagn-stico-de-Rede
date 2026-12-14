const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const script = path.join(__dirname, "script.js");
const simularRede = `
    const assert = require("node:assert/strict");
    const { EventEmitter } = require("node:events");

    require("node:dns").promises.resolve4 = async dominio => {
        assert.equal(dominio, "example.test");
        return ["192.0.2.10"];
    };
    require("node:https").get = (url, responder) => {
        assert.equal(url, process.argv[2]);
        setImmediate(() => responder({ statusCode: 200, resume() {} }));
        const requisicao = new EventEmitter();
        requisicao.setTimeout = () => {};
        return requisicao;
    };

    require(process.argv[1]);
`;

function executar(t) {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "netguard-"));
    t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));

    const pasta = path.join(cwd, "reports");
    return {
        pasta,
        rodar(entrada, urlEsperada = "https://example.test") {
            const resultado = spawnSync(process.execPath, ["-e", simularRede, script, urlEsperada], {
                cwd, input: entrada, encoding: "utf8", timeout: 5000
            });
            assert.ifError(resultado.error);
            return resultado;
        }
    };
}

test("recusa entradas vazias e domínios inválidos sem iniciar o diagnóstico", t => {
    const { pasta, rodar } = executar(t);

    for (const entrada of ["", "   ", "bad domain", "-exemplo.com", "example..com", "https:///example.com"]) {
        const resultado = rodar(entrada + "\n");
        assert.equal(resultado.status, 1);
        assert.match(resultado.stderr, /Domínio inválido/);
        assert.doesNotMatch(resultado.stdout, /Consultando DNS/);
    }
    assert.equal(fs.existsSync(pasta), false);
});

test("encerra normalmente ao receber EOF sem entrada", t => {
    const { pasta, rodar } = executar(t);
    const resultado = rodar("");

    assert.equal(resultado.status, 0);
    assert.match(resultado.stdout, /Nenhum domínio informado/);
    assert.equal(resultado.stderr, "");
    assert.equal(fs.existsSync(pasta), false);
});

test("normaliza domínios e URLs HTTP(S) e não sobrescreve relatórios", t => {
    const { pasta, rodar } = executar(t);
    fs.mkdirSync(pasta);
    const antigo = path.join(pasta, "relatorio.txt");
    fs.writeFileSync(antigo, "relatório anterior");

    const arquivos = new Set();
    for (const entrada of ["example.test", " https://EXAMPLE.TEST/caminho?busca=1#trecho ", "http://example.test/caminho"]) {
        const resultado = rodar(entrada + "\n");
        assert.equal(resultado.status, 0, resultado.stderr);
        assert.equal(resultado.stderr, "");

        const caminho = resultado.stdout.match(/Relatório salvo em reports\/(relatorio-.+\.txt)/);
        assert.ok(caminho, resultado.stdout);
        arquivos.add(caminho[1]);
        const relatorio = fs.readFileSync(path.join(pasta, caminho[1]), "utf8");
        assert.match(relatorio, /^Domínio: example\.test$/m);
        assert.match(relatorio, /^IP: 192\.0\.2\.10$/m);
        assert.match(relatorio, /^Status HTTP: 200$/m);
    }

    assert.equal(arquivos.size, 3);
    assert.deepEqual(fs.readdirSync(pasta).sort(), [...arquivos, "relatorio.txt"].sort());
    assert.equal(fs.readFileSync(antigo, "utf8"), "relatório anterior");
});

test("inclui a porta HTTPS testada no terminal e no relatório", t => {
    const { pasta, rodar } = executar(t);
    const resultado = rodar("https://example.test:8443/caminho\n", "https://example.test:8443");

    assert.equal(resultado.status, 0, resultado.stderr);
    assert.match(resultado.stdout, /^Domínio: example\.test:8443$/m);
    const [arquivo] = fs.readdirSync(pasta);
    const relatorio = fs.readFileSync(path.join(pasta, arquivo), "utf8");
    assert.match(relatorio, /^Domínio: example\.test:8443$/m);
    assert.match(relatorio, /^IP: 192\.0\.2\.10$/m);
});

test("informa falha ao criar o relatório se reports for um arquivo", t => {
    const { pasta, rodar } = executar(t);
    fs.writeFileSync(pasta, "arquivo existente");
    const resultado = rodar("example.test\n");

    assert.equal(resultado.status, 1);
    assert.match(resultado.stderr, /^\s*Não foi possível salvar o relatório em reports\//);
    assert.doesNotMatch(resultado.stdout, /Relatório salvo/);
    assert.equal(fs.readFileSync(pasta, "utf8"), "arquivo existente");
});

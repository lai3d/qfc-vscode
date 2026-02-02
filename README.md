# QuantumScript for VS Code

QuantumScript language support for QFC blockchain smart contracts.

## Features

- **Syntax Highlighting** - Full TextMate grammar for `.qs` and `.qsc` files
- **Code Snippets** - Quick templates for contracts, functions, events, and more
- **Language Server** - Diagnostics, completions, and hover info (requires qsc-lsp)
- **Commands** - Format, compile, and manage the language server

## Installation

### From VSIX

```bash
code --install-extension quantumscript-0.1.0.vsix
```

### From Source

```bash
cd qfc-vscode
npm install
npm run compile
# Press F5 in VS Code to launch Extension Development Host
```

## Requirements

- VS Code 1.85.0 or higher
- (Optional) `qsc-lsp` for full language server features
- (Optional) `qsc` compiler for compilation

## Extension Settings

| Setting | Default | Description |
|---------|---------|-------------|
| `quantumscript.lsp.enabled` | `true` | Enable the Language Server |
| `quantumscript.lsp.path` | `qsc-lsp` | Path to the LSP executable |
| `quantumscript.format.onSave` | `false` | Format files on save |
| `quantumscript.trace.server` | `off` | LSP trace level (off/messages/verbose) |

## Commands

- **QuantumScript: Restart Language Server** - Restart the LSP
- **QuantumScript: Format Document** - Format the current file
- **QuantumScript: Compile Contract** - Compile to bytecode

## Snippets

| Prefix | Description |
|--------|-------------|
| `contract` | Create a new contract |
| `contractc` | Contract with constructor |
| `fn` | Public function |
| `fnv` | View function |
| `fnp` | Payable function |
| `fnpar` | Parallel function |
| `event` | Define an event |
| `emit` | Emit an event |
| `struct` | Define a struct |
| `enum` | Define an enum |
| `resource` | Define a resource type |
| `mapping` | Define a mapping |
| `erc20` | Full ERC-20 token template |
| `spec` | Formal verification spec |
| `invariant` | Contract invariant |

## Language Features

QuantumScript combines the best of Solidity, Rust, and Move:

```quantumscript
contract Token {
    storage {
        balances: mapping(address => u256),
        total_supply: u256,
    }

    event Transfer { from: address, to: address, value: u256 }

    pub fn transfer(to: address, amount: u256) -> bool {
        require(balances[msg.sender] >= amount, "Insufficient balance");
        balances[msg.sender] -= amount;
        balances[to] += amount;
        emit Transfer { from: msg.sender, to: to, value: amount };
        return true;
    }
}
```

## Development

```bash
# Install dependencies
npm install

# Compile TypeScript
npm run compile

# Watch mode
npm run watch

# Lint
npm run lint

# Package
npm run package
```

## License

MIT

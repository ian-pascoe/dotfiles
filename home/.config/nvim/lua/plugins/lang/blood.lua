vim.api.nvim_create_autocmd('User', {
  group = vim.api.nvim_create_augroup('blood_treesitter', { clear = true }),
  pattern = 'TSUpdate',
  callback = function()
    require('nvim-treesitter.parsers').blood = {
      install_info = {
        url = 'https://github.com/anomalyco/tree-sitter-blood',
      },
    }
  end,
})

return {
  {
    'anomalyco/blood',
    lazy = false,
    config = function(plugin)
      local rtp = plugin.dir .. '/editors/nvim'
      vim.opt.rtp:append(rtp)
      require('lazy.core.loader').packadd(rtp)
    end,
  },
  {
    'nvim-treesitter/nvim-treesitter',
    opts = {
      ensure_installed = { 'blood' },
    },
  },
  {
    'neovim/nvim-lspconfig',
    opts = {
      servers = {
        blood = {
          enabled = vim.fn.executable('blood') == 1,
          mason = false,
          cmd = { 'blood', 'lsp' },
          filetypes = { 'blood' },
          root_dir = function(bufnr, on_dir)
            local name = vim.api.nvim_buf_get_name(bufnr)
            local root = vim.fs.root(name, 'workspace.blood') or vim.fs.root(name, 'package.blood') or vim.fs.root(name, '.git')
            if root then
              on_dir(root)
            end
          end,
        },
      },
    },
  },
}

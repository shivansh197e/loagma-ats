/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'sans-serif'],
        serif: ['Newsreader', 'Georgia', '"Times New Roman"', 'serif'],
      },
      colors: {
        loagma: {
          canvas: '#fafaf7',
          surface: '#ffffff',
          soft: '#faf7ec',
          stone: '#f2efe4',
          border: '#e8e4d4',
          'border-strong': '#d7cb75',
          divider: '#f0ece0',
          maroon: '#702003',
          'maroon-hover': '#541702',
          'maroon-soft': '#fbeae5',
          gold: '#eaba32',
          'gold-hover': '#d9a81f',
          'gold-soft': '#fdf4d6',
          'gold-ink': '#6b4a00',
          khaki: '#d7cb75',
          'khaki-soft': '#f4f0d8',
          'khaki-ink': '#4d462e',
          ink: '#1a1611',
          'ink-secondary': '#5c5648',
          'ink-muted': '#6e6859',
          'ink-subtle': '#8a8372',
          success: '#17a589',
          'success-soft': '#e6f7f3',
          'success-ink': '#0d6e5b',
          danger: '#c0392b',
          'danger-hover': '#a32e22',
          'danger-soft': '#fdecec',
          'danger-ink': '#9b2c20',
          warning: '#b45309',
          'warning-soft': '#fef3c7',
          'warning-ink': '#92400e',
        },
      },
      borderRadius: {
        card: '14px',
        control: '8px',
      },
      boxShadow: {
        'loagma-sm': '0 2px 10px rgba(112, 32, 3, 0.06)',
        'loagma-md': '0 8px 24px rgba(112, 32, 3, 0.09)',
        'loagma-drawer':
          '-12px 0 36px -4px rgba(112, 32, 3, 0.14), -4px 0 12px rgba(26, 22, 17, 0.06)',
        'loagma-modal':
          '0 24px 48px -12px rgba(112, 32, 3, 0.18), 0 8px 20px -6px rgba(26, 22, 17, 0.08)',
      },
    },
  },
  plugins: [],
}

/** Tailwind CSS 정적 빌드 설정 — web/tailwind.css 를 미리 생성해 CDN JIT 스크립트를 대신한다.
 *  클래스가 바뀌면 `npm run build:css`(또는 `npm run build`)로 다시 만든 뒤 커밋한다. */
module.exports = {
  content: ['./web/*.html', './web/*.js', './web/src/*.jsx'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Pretendard', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
      colors: {
        fastfive: {
          main: '#10543D',
          light: '#1B8C66',
          dark: '#0B3A2A',
          bg: '#F2F6F4',
        },
      },
    },
  },
};

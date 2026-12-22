# AI Agent Harness Playground

Mini coding agent dùng OpenAI để sửa lỗi phép cộng trong dự án Python mẫu. Dashboard hiển thị từng lần gọi tool, nội dung context, bộ nhớ và biểu đồ so sánh token trước và sau xử lý.

## Chạy trên Windows với VS Code

Cài Python 3.12 và Node.js 22 có npm. Mở thư mục repo trong VS Code, chọn Terminal → New Terminal (PowerShell). Chạy lần đầu từ thư mục gốc.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm.cmd ci
npm.cmd run build
Copy-Item .env.example .env
```

Mở `.env`, điền `OPENAI_API_KEY` và lưu. Mặc định dùng `gpt-4.1-mini`. Nếu đổi `MODEL`, chọn model OpenAI hỗ trợ Chat Completions và tool calling. Đừng đưa key vào chat hoặc commit. Lượt gọi API có thể phát sinh chi phí.

```powershell
.\.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8000
```

Mở [dashboard](http://127.0.0.1:8000), chọn tác vụ rồi nhấn Enter. Lần sau chỉ cần chạy lệnh uvicorn. Sau khi sửa UI, chạy lại build và tải lại trang. Sau khi đổi .env, khởi động lại server bằng Ctrl+C và lệnh trên.

## Kịch bản thuyết trình

1. **Agent Loop** — Chọn “Tìm và sửa lỗi”. Mở “Xem context gửi đi” để chỉ ra quy tắc AGENTS.md và schema tool. Theo dõi agent gọi list_files, read_file, run_tests, write_file rồi run_tests. Mở từng dòng tool để xem đối số và kết quả. Đối chiếu phép trừ ban đầu với mã mới và bốn dòng PASS. Thứ tự thực tế do model quyết định.
2. **Context Management** — Nhấn “Phiên mới”, đặt giới hạn 1.000 token, chọn “Pruning + Compaction” và gửi “Thử nén context”. Nếu chưa có lần nén, yêu cầu đọc lại từng file và chạy test. Mở dòng giảm token để so sánh ba giá trị. Hỏi “Ban đầu tôi yêu cầu gì? Bạn đã sửa file nào?”. Nếu vượt ngân sách, tăng lên 1.500 hoặc 2.000 rồi gửi “Tiếp tục”.
3. **So sánh** — Tạo phiên mới cho mỗi chế độ, giữ cùng model, bộ nhớ, ngân sách và câu hỏi. Ghi số token API, thời gian, số lần gọi, kết quả test và khả năng nhớ yêu cầu đầu tiên trước khi đổi phiên. Lặp lại để thấy biến động giữa các lần chạy. Chế độ không xử lý có thể dừng sớm khi đầy context.
4. **Memory** — Gửi “Ghi nhớ qua phiên”, đợi thông tin xuất hiện ở cột trái. Tạo phiên mới rồi hỏi “Dự án dùng công nghệ gì và quy tắc đặt tên nào?”. Xóa ghi nhớ bằng biểu tượng thùng rác và tạo phiên mới để đối chứng.

## Demo Dual Context trong 2 phút

1. Mở **Dual Context** trên thanh đầu trang. Giữ giới hạn 4.000 token và chọn **Chạy so sánh**. Mỗi lần nhấn sẽ chạy hai lượt OpenAI liên tiếp, có tính phí theo usage. Cả hai dùng cùng model, bài sửa lỗi phép cộng và bản sao mới của dự án. Bản nháp và bộ nhớ của hội thoại riêng được giữ nguyên.
2. Mở **Main Context** bên Single. Main tự gọi tool nên thấy mã nguồn, log lỗi và kết quả kiểm thử. Ở Dual, Main lập kế hoạch rồi giao cho Worker có lịch sử riêng. Mở **Worker Context** để xem các tool và đối chiếu với **Main Context**. Chỉ báo cáo văn bản của Worker (tối đa 700 ký tự) được chuyển về Main, không chuyển chuỗi gọi tool.
3. So sánh context Main lớn nhất (ước tính đầu vào sau xử lý, gồm schema tool) với tổng token API thực tế (đầu vào và đầu ra của mọi lượt gọi). Main có thể cần ít chỗ hơn nhưng tổng token vẫn tăng do Worker và bước tổng hợp. Không suy ra chi phí từ kích thước context.
4. Chạy lại vài lần. Tỷ lệ hoàn thành tính theo từng chế độ, chiến lược và giới hạn kể từ khi mở phiên. Một lần hoàn thành cần sửa file và chạy đạt cả bốn test sau sửa. Dừng do hết ngân sách hoặc hết lượt tính là thất bại. Lỗi kết nối hay xác thực được loại khỏi mẫu. **Phiên mới** xóa thống kê.
5. Điểm giữ thông tin kiểm tra ba trường trong kết luận của Main bằng đối chiếu văn bản với đáp án bài mẫu (`FILE=calculator.py`, `BUG=-`, `PASS=4`). Sai định dạng có thể mất điểm. Điểm này đo khả năng báo cáo lại ba dữ kiện, không đánh giá toàn bộ chất lượng câu trả lời. Hạ ngân sách để quan sát ảnh hưởng của compaction.

## Cách hoạt động và giới hạn

- React, Tailwind và Recharts hiển thị trạng thái qua WebSocket từ FastAPI. Mỗi kết nối có lịch sử và bản sao file riêng trong RAM. Tải lại trang hoặc tạo phiên mới sẽ khôi phục mẫu có lỗi. Bộ nhớ SQLite trong `data/` được truy xuất theo ID lưu ở trình duyệt trên cùng địa chỉ. Xóa ghi nhớ không xóa nội dung đã có trong hội thoại hiện tại.
- Agent chỉ nhận nội dung file qua tool khi cần, ngoại trừ AGENTS.md luôn có trong system prompt. Lời nhắn, ghi nhớ và dữ liệu tool trong context được gửi tới OpenAI. Chỉ dùng cục bộ, tránh nhập dữ liệu nhạy cảm.
- Ngân sách mặc định 4.000 token là giới hạn đầu vào của bản demo. Ước tính bằng số byte UTF-8 của JSON chia ba, gồm cả schema tool. Ở mức 80%, pruning rút gọn các kết quả tool cũ. Nếu vẫn vượt ngưỡng, compaction tạo lược sử bằng quy tắc, giữ phần đầu yêu cầu gốc, tác vụ hiện tại, file đã sửa, trạng thái test và lượt gần nhất. Một số chi tiết có thể mất. Biểu đồ ghi từng lần chuẩn bị context. Token API là tổng usage đầu vào và đầu ra do OpenAI trả về. Tối đa 14 lượt gọi mỗi yêu cầu.
- Chỉ cho phép sửa hàm add trong bản sao calculator.py. Bộ kiểm thử đối chiếu cây cú pháp với hai phép toán được phép, sau đó chạy toán tử tương ứng trên bốn ca cố định. Không thực thi mã tùy ý, không ghi đè file trong repo.

## Kiểm thử không cần API key

Sau khi cài và build, chạy các lệnh sau. Bài kiểm tra giao diện dùng Edge trên Windows và cổng 8765.

```powershell
.\.venv\Scripts\python.exe -m unittest -v
node smoke.cjs
```

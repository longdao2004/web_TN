import { Injectable } from '@nestjs/common';
import { MailerService } from '@nestjs-modules/mailer';

@Injectable()
export class MailService {
  constructor(private readonly mailerService: MailerService) {}

  // Gửi mail chào mừng
  async sendWelcomeEmail(email: string, name: string) {
    try {
      await this.mailerService.sendMail({
        to: email,
        subject: 'Chào mừng đến với Nông Sản Sạch',
        html: `<h2>Xin chào ${name},</h2>
        <p>Cảm ơn bạn đã đăng ký tài khoản tại hệ thống của chúng tôi.</p>
        <p>Chúc bạn có trải nghiệm mua sắm tuyệt vời!</p>`,
      });
      console.log(`Đã gửi email chào mừng tới ${email}`);
    } catch (error) {
      console.error('Lỗi khi gửi email chào mừng:', error);
    }
  }

  // Gửi mail quên mật khẩu
  async sendForgotPasswordEmail(email: string, token: string) {
    try {
      const resetLink = `http://localhost:3001/dat-lai-mat-khau?token=${token}`;

      await this.mailerService.sendMail({
        to: email,
        subject: 'Yêu cầu khôi phục mật khẩu',
        html: `<h2>Yêu cầu khôi phục mật khẩu</h2>
        <p>Bạn đã yêu cầu đặt lại mật khẩu. Vui lòng click vào link bên dưới để thực hiện:</p>
        <a href="${resetLink}">${resetLink}</a>
        <p>Link này sẽ hết hạn sau 15 phút.</p>
        <p>Nếu bạn không yêu cầu, vui lòng bỏ qua email này.</p>`,
      });
      console.log(`Đã gửi email khôi phục mật khẩu tới ${email}`);
    } catch (error) {
      console.error('Lỗi khi gửi email khôi phục mật khẩu:', error);
    }
  }

  // Gửi mail xác nhận tiếp nhận hồ sơ đăng ký mở gian hàng
  async sendSellerRegistrationEmail(
    email: string,
    name: string,
    storeName: string,
  ) {
    try {
      await this.mailerService.sendMail({
        to: email,
        subject: `AgriMarket - Tiếp nhận hồ sơ mở gian hàng "${storeName}"`,
        html: `
          <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1f2937;">
            <h2 style="color: #059669;">Xin chào ${name},</h2>
            <p>Cảm ơn bạn đã đăng ký trở thành đối tác bán hàng tại <strong>AgriMarket</strong>.</p>
            <p>Hệ thống đã tiếp nhận hồ sơ mở gian hàng <strong>"${storeName}"</strong> của bạn và hiện đang ở trạng thái <strong>Chờ Quản trị viên phê duyệt</strong>.</p>
            <p>Ngay khi Quản trị viên hoàn tất kiểm duyệt, chúng tôi sẽ gửi email thông báo để bạn có thể đăng nhập vào <strong>Kênh Người Bán</strong> và bắt đầu đăng bán nông sản.</p>
            <p style="margin-top: 20px; color: #6b7280; font-size: 13px;">Trân trọng,<br/>Đội ngũ AgriMarket - Sàn Nông Sản Sạch</p>
          </div>
        `,
      });
      console.log(`Đã gửi email xác nhận đăng ký gian hàng tới ${email}`);
    } catch (error) {
      console.error('Lỗi khi gửi email xác nhận đăng ký gian hàng:', error);
    }
  }

  // Gửi mail chúc mừng khi Admin phê duyệt gian hàng
  async sendStoreApprovedEmail(
    email: string,
    name: string,
    storeName: string,
  ) {
    try {
      const loginUrl = 'http://localhost:3001/dang-nhap';
      await this.mailerService.sendMail({
        to: email,
        subject: `AgriMarket - Gian hàng "${storeName}" đã được phê duyệt!`,
        html: `
          <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1f2937;">
            <h2 style="color: #059669;">Chúc mừng ${name}!</h2>
            <p>Hồ sơ gian hàng <strong>"${storeName}"</strong> của bạn đã được Quản trị viên <strong>phê duyệt thành công</strong>.</p>
            <p>Tài khoản của bạn đã chính thức được cấp quyền <strong>Người bán</strong>. Bạn có thể đăng nhập ngay bây giờ để thiết lập gian hàng, thêm nông sản và quản lý lô hàng:</p>
            <p style="margin: 20px 0;">
              <a href="${loginUrl}" style="background-color: #059669; color: #ffffff; padding: 10px 20px; text-decoration: none; border-radius: 8px; font-weight: bold;">
                Đăng nhập Kênh Người Bán
              </a>
            </p>
            <p style="margin-top: 20px; color: #6b7280; font-size: 13px;">Chúc bạn kinh doanh thuận lợi!<br/>Đội ngũ AgriMarket - Sàn Nông Sản Sạch</p>
          </div>
        `,
      });
      console.log(`Đã gửi email phê duyệt gian hàng tới ${email}`);
    } catch (error) {
      console.error('Lỗi khi gửi email phê duyệt gian hàng:', error);
    }
  }

  // Gửi mail thông báo khi Admin từ chối hồ sơ hoặc khóa gian hàng
  async sendStoreRejectedOrLockedEmail(
    email: string,
    name: string,
    storeName: string,
    wasPending: boolean,
  ) {
    try {
      const subject = wasPending
        ? `AgriMarket - Hồ sơ mở gian hàng "${storeName}" chưa được phê duyệt`
        : `AgriMarket - Gian hàng "${storeName}" đã bị tạm khóa`;
      const body = wasPending
        ? `<p>Rất tiếc, hồ sơ đăng ký mở gian hàng <strong>"${storeName}"</strong> của bạn hiện chưa đáp ứng điều kiện và đã bị Quản trị viên từ chối.</p>
           <p>Vui lòng kiểm tra lại thông tin gian hàng hoặc liên hệ bộ phận hỗ trợ của AgriMarket để được hướng dẫn bổ sung.</p>`
        : `<p>Gian hàng <strong>"${storeName}"</strong> của bạn đã bị Ban quản trị tạm khóa hoạt động và toàn bộ sản phẩm đã được ẩn khỏi sàn.</p>
           <p>Quyền tài khoản của bạn đã được chuyển về Người mua. Vui lòng liên hệ Ban quản trị nếu bạn cần hỗ trợ hoặc khiếu nại.</p>`;

      await this.mailerService.sendMail({
        to: email,
        subject,
        html: `
          <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1f2937;">
            <h2 style="color: #dc2626;">Xin chào ${name},</h2>
            ${body}
            <p style="margin-top: 20px; color: #6b7280; font-size: 13px;">Trân trọng,<br/>Đội ngũ AgriMarket - Sàn Nông Sản Sạch</p>
          </div>
        `,
      });
      console.log(`Đã gửi email thông báo trạng thái gian hàng tới ${email}`);
    } catch (error) {
      console.error('Lỗi khi gửi email thông báo trạng thái gian hàng:', error);
    }
  }

  // Gửi mail thông báo khi Admin khóa / xóa tài khoản người dùng (kèm thông báo khóa gian hàng nếu là Người bán)
  async sendAccountLockedEmail(
    email: string,
    name: string,
    storeName?: string | null,
  ) {
    try {
      const storeNotice = storeName
        ? `<p>Gian hàng <strong>"${storeName}"</strong> thuộc tài khoản của bạn cũng đã được tạm khóa và toàn bộ sản phẩm đã được ẩn khỏi sàn.</p>`
        : '';

      await this.mailerService.sendMail({
        to: email,
        subject: 'AgriMarket - Thông báo tài khoản của bạn đã bị khóa',
        html: `
          <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1f2937;">
            <h2 style="color: #dc2626;">Xin chào ${name},</h2>
            <p>Tài khoản <strong>${email}</strong> trên hệ thống <strong>AgriMarket</strong> đã bị Quản trị viên tạm khóa / vô hiệu hóa.</p>
            ${storeNotice}
            <p>Nếu bạn cho rằng đây là nhầm lẫn hoặc cần hỗ trợ mở lại tài khoản, vui lòng liên hệ Ban quản trị AgriMarket.</p>
            <p style="margin-top: 20px; color: #6b7280; font-size: 13px;">Trân trọng,<br/>Đội ngũ AgriMarket - Sàn Nông Sản Sạch</p>
          </div>
        `,
      });
      console.log(`Đã gửi email thông báo khóa tài khoản tới ${email}`);
    } catch (error) {
      console.error('Lỗi khi gửi email thông báo khóa tài khoản:', error);
    }
  }

  // Gửi mail thông báo cho Người bán khi Admin phê duyệt hoặc từ chối sản phẩm mới
  async sendProductModerationEmail(
    email: string,
    sellerName: string,
    productName: string,
    approved: boolean,
    reason?: string | null,
  ) {
    try {
      const sellerProductsUrl = 'http://localhost:3001/seller/products';
      const subject = approved
        ? `AgriMarket - Sản phẩm "${productName}" đã được phê duyệt!`
        : `AgriMarket - Sản phẩm "${productName}" cần chỉnh sửa lại`;

      const htmlBody = approved
        ? `
          <h2 style="color: #059669;">Sản phẩm đã được phê duyệt!</h2>
          <p>Xin chào <strong>${sellerName}</strong>,</p>
          <p>Sản phẩm <strong>"${productName}"</strong> của bạn đã được Quản trị viên kiểm duyệt và <strong>chính thức hiển thị bán</strong> trên sàn AgriMarket.</p>
          <p style="margin: 20px 0;">
            <a href="${sellerProductsUrl}" style="background-color: #059669; color: #ffffff; padding: 10px 20px; text-decoration: none; border-radius: 8px; font-weight: bold;">
              Xem danh sách sản phẩm
            </a>
          </p>
        `
        : `
          <h2 style="color: #dc2626;">Sản phẩm chưa đạt yêu cầu kiểm duyệt</h2>
          <p>Xin chào <strong>${sellerName}</strong>,</p>
          <p>Rất tiếc, sản phẩm <strong>"${productName}"</strong> của bạn hiện chưa được phê duyệt lên hệ thống.</p>
          <div style="background-color: #fef2f2; border-left: 4px solid #dc2626; padding: 12px 16px; margin: 16px 0;">
            <strong>Lý do từ chối:</strong> ${reason || 'Thông tin sản phẩm chưa đầy đủ hoặc chưa hợp lệ.'}
          </div>
          <p>Vui lòng vào Kênh Người Bán để chỉnh sửa bổ sung thông tin. Sau khi lưu lại, sản phẩm sẽ tự động được gửi kiểm duyệt lại.</p>
          <p style="margin: 20px 0;">
            <a href="${sellerProductsUrl}" style="background-color: #dc2626; color: #ffffff; padding: 10px 20px; text-decoration: none; border-radius: 8px; font-weight: bold;">
              Chỉnh sửa sản phẩm ngay
            </a>
          </p>
        `;

      await this.mailerService.sendMail({
        to: email,
        subject,
        html: `
          <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1f2937;">
            ${htmlBody}
            <p style="margin-top: 20px; color: #6b7280; font-size: 13px;">Trân trọng,<br/>Đội ngũ AgriMarket - Sàn Nông Sản Sạch</p>
          </div>
        `,
      });
      console.log(`Đã gửi email kiểm duyệt sản phẩm tới ${email}`);
    } catch (error) {
      console.error('Lỗi khi gửi email kiểm duyệt sản phẩm:', error);
    }
  }

  // Gửi mail thông báo cho Người bán khi Admin phê duyệt hoặc từ chối chứng nhận chất lượng
  async sendCertificateModerationEmail(
    email: string,
    sellerName: string,
    certificateName: string,
    productName: string,
    approved: boolean,
    reason?: string | null,
  ) {
    try {
      const sellerCertUrl = 'http://localhost:3001/seller/certificates';
      const subject = approved
        ? `AgriMarket - Chứng nhận "${certificateName}" cho "${productName}" đã được phê duyệt!`
        : `AgriMarket - Chứng nhận "${certificateName}" cho "${productName}" chưa được phê duyệt`;

      const htmlBody = approved
        ? `
          <h2 style="color: #059669;">Chứng nhận đã được xác thực!</h2>
          <p>Xin chào <strong>${sellerName}</strong>,</p>
          <p>Chứng nhận <strong>"${certificateName}"</strong> cho sản phẩm <strong>"${productName}"</strong> đã được Quản trị viên phê duyệt.</p>
          <p>Huy hiệu chứng nhận cùng ảnh minh chứng đã chính thức hiển thị trên trang sản phẩm phía Người mua.</p>
        `
        : `
          <h2 style="color: #dc2626;">Chứng nhận chưa đạt yêu cầu kiểm duyệt</h2>
          <p>Xin chào <strong>${sellerName}</strong>,</p>
          <p>Chứng nhận <strong>"${certificateName}"</strong> cho sản phẩm <strong>"${productName}"</strong> hiện chưa được phê duyệt.</p>
          <div style="background-color: #fef2f2; border-left: 4px solid #dc2626; padding: 12px 16px; margin: 16px 0;">
            <strong>Lý do từ chối:</strong> ${reason || 'Thông tin hoặc ảnh chứng nhận chưa rõ ràng.'}
          </div>
          <p>Vui lòng vào mục <strong>Quản lý Chứng nhận</strong> để chỉnh sửa thông tin hoặc tải lại ảnh rõ nét hơn.</p>
        `;

      await this.mailerService.sendMail({
        to: email,
        subject,
        html: `
          <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1f2937;">
            ${htmlBody}
            <p style="margin: 20px 0;">
              <a href="${sellerCertUrl}" style="background-color: #059669; color: #ffffff; padding: 10px 20px; text-decoration: none; border-radius: 8px; font-weight: bold;">
                Mở Quản lý Chứng nhận
              </a>
            </p>
            <p style="margin-top: 20px; color: #6b7280; font-size: 13px;">Trân trọng,<br/>Đội ngũ AgriMarket - Sàn Nông Sản Sạch</p>
          </div>
        `,
      });
      console.log(`Đã gửi email kiểm duyệt chứng nhận tới ${email}`);
    } catch (error) {
      console.error('Lỗi khi gửi email kiểm duyệt chứng nhận:', error);
    }
  }
}

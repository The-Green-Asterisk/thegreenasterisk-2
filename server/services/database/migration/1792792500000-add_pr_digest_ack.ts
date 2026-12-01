import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Adds pr_digest_ack, the acks clicked on the PR digest page that pr-watch
 * hasn't pulled yet.
 */
export class AddPrDigestAck1792792500000 implements MigrationInterface {
    name = 'AddPrDigestAck1792792500000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        if (await queryRunner.hasTable("pr_digest_ack")) return;

        await queryRunner.query("CREATE TABLE `pr_digest_ack` (`id` int NOT NULL AUTO_INCREMENT, `url` varchar(255) NOT NULL, `requestedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE INDEX `IDX_pr_digest_ack_url` (`url`), PRIMARY KEY (`id`)) ENGINE=InnoDB");
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        if (await queryRunner.hasTable("pr_digest_ack")) {
            await queryRunner.query("DROP TABLE `pr_digest_ack`");
        }
    }
}
